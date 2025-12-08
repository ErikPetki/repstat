import json
import os
from sqlalchemy.orm import Session
from app.db.session import SessionLocal, engine
from app.db.base import Base
from app.models.muscle_group import MuscleGroup
from app.models.equipment import Equipment
from app.models.exercise_base import ExerciseBase
from app.models.exercise_variant import ExerciseVariant

def seed_data():
    db = SessionLocal()
    try:
        # 1. Beolvassuk a JSON fájlt
        file_path = os.path.join(os.path.dirname(__file__), "data/initial_exercises.json")
        with open(file_path, "r") as f:
            data = json.load(f)

        print(">>> Seeding Equipments...")
        # 2. Eszközök feltöltése
        equipment_map = {} # Név -> ID map
        for eq_name in data["equipments"]:
            equipment = db.query(Equipment).filter(Equipment.name == eq_name).first()
            if not equipment:
                equipment = Equipment(name=eq_name)
                db.add(equipment)
                db.commit()
                db.refresh(equipment)
            equipment_map[eq_name] = equipment.id

        print(">>> Seeding Muscle Groups and Exercises...")
        # 3. Izomcsoportok és Gyakorlatok feltöltése
        for mg_data in data["muscle_groups"]:
            mg_name = mg_data["name"]
            muscle_group = db.query(MuscleGroup).filter(MuscleGroup.name == mg_name).first()
            if not muscle_group:
                muscle_group = MuscleGroup(name=mg_name)
                db.add(muscle_group)
                db.commit()
                db.refresh(muscle_group)

            for ex_data in mg_data["exercises"]:
                ex_name = ex_data["name"]
                # Keressük az alapgyakorlatot
                exercise_base = db.query(ExerciseBase).filter(
                    ExerciseBase.name == ex_name,
                    ExerciseBase.muscle_group_id == muscle_group.id
                ).first()

                if not exercise_base:
                    exercise_base = ExerciseBase(name=ex_name, muscle_group_id=muscle_group.id)
                    db.add(exercise_base)
                    db.commit()
                    db.refresh(exercise_base)

                # Variációk létrehozása
                for var_data in ex_data["variants"]:
                    eq_name = var_data["equipment"]
                    properties = var_data["properties"]
                    eq_id = equipment_map.get(eq_name)

                    if not eq_id:
                        print(f"Warning: Equipment '{eq_name}' not found for exercise '{ex_name}'")
                        continue

                    # Ellenőrizzük, hogy létezik-e már ez a variáció
                    # Megjegyzés: Ez egy egyszerűsített ellenőrzés, feltételezve, hogy a tulajdonságok sorrendje konzisztens
                    variant = db.query(ExerciseVariant).filter(
                        ExerciseVariant.exercise_base_id == exercise_base.id,
                        ExerciseVariant.equipment_id == eq_id,
                        ExerciseVariant.properties == properties
                    ).first()

                    if not variant:
                        variant = ExerciseVariant(
                            exercise_base_id=exercise_base.id,
                            equipment_id=eq_id,
                            properties=properties
                        )
                        db.add(variant)

        db.commit()
        print(">>> Seeding completed successfully.")

    except Exception as e:
        print(f"Error during seeding: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    # Biztosítjuk, hogy a táblák léteznek (ha esetleg még nem futott volna a create_db.py)
    Base.metadata.create_all(bind=engine)
    seed_data()
