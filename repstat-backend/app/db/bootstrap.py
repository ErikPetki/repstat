from sqlalchemy import inspect, text

from app.db.base import Base  # noqa: F401 - ensures model metadata is fully loaded
from app.db.session import engine, SessionLocal
from app.models.muscle_group import MuscleGroup
from app.models.exercise import Exercise
# Feltételezzük, hogy ezek a modellek léteznek az app/models/planner.py-ban
from app.models.planner import WorkoutPlan, PlanDay, PlanExercise


def _sqlite_add_column_if_missing(table_name: str, column_sql: str, column_name: str) -> None:
    inspector = inspect(engine)
    columns = {col["name"] for col in inspector.get_columns(table_name)}
    if column_name in columns:
        return

    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {column_sql}"))


def seed_initial_data():
    db = SessionLocal()
    try:
        # Ellenőrizzük, hogy vannak-e már izomcsoportok
        if db.query(MuscleGroup).first():
            return  # Ha van adat, nem csinálunk semmit

        print("Adatbázis inicializálása alap adatokkal...")

        # 1. Izomcsoportok létrehozása
        muscles = {
            "Mell": [
                "Fekvenyomás",
                "Fekvenyomás kézi súlyzóval",
                "Tárogatás",
                "Tolódzkodás",
                "Csigás összehúzás"
            ],
            "Hát": [
                "Húzódzkodás",
                "Evezés rúddal",
                "Lehúzás csigán",
                "Evezés kézi súlyzóval",
                "Felhúzás"
            ],
            "Láb": [
                "Guggolás",
                "Lábtoló",
                "Kitörés",
                "Combnyújtás",
                "Combhajlítás"
            ],
            "Váll": [
                "Mellről nyomás",
                "Oldalemelés",
                "Előre emelés",
                "Döntött törzsű oldalemelés",
                "Állig húzás"
            ],
            "Bicepsz": [
                "Bicepsz állva rúddal",
                "Kalapács bicepsz",
                "Scott pados bicepsz",
                "Koncentrált bicepsz",
                "Bicepsz ülve kézi súlyzóval"
            ],
            "Tricepsz": [
                "Tricepsz letolás csigán",
                "Homlokra engedés",
                "Szűk nyomás",
                "Lórúgás",
                "Egykezes tricepsz nyújtás fej felett"
            ],
            "Has": [
                "Hasprés",
                "Lábemelés",
                "Plank",
                "Harangozás",
                "Orosz twist"
            ]
        }

        for muscle_name, exercises in muscles.items():
            # Izomcsoport mentése (user_id=None -> System data)
            muscle_group = MuscleGroup(name=muscle_name, user_id=None)
            db.add(muscle_group)
            db.flush()  # Hogy megkapjuk az ID-t

            # Gyakorlatok mentése ehhez az izomcsoporthoz
            for ex_name in exercises:
                exercise = Exercise(
                    name=ex_name,
                    muscle_group_id=muscle_group.id,
                    user_id=None  # System data
                )
                db.add(exercise)
        
        db.flush() # Hogy a gyakorlatok ID-jai elérhetőek legyenek

        # 2. Alap edzéstervek létrehozása (PPL, Arnold)
        if not db.query(WorkoutPlan).first():
            print("Alap edzéstervek létrehozása...")

            def get_ex_id(name):
                ex = db.query(Exercise).filter(Exercise.name == name).first()
                return ex.id if ex else None

            # --- PPL (Push/Pull/Legs) ---
            ppl = WorkoutPlan(name="PPL (Push/Pull/Legs)", description="Klasszikus felosztás: Nyomó, Húzó, Láb.", user_id=None)
            db.add(ppl)
            db.flush()

            # Push Nap (Mell, Váll, Tricepsz)
            push_day = PlanDay(plan_id=ppl.id, name="Push (Nyomó)", order_index=1)
            db.add(push_day)
            db.flush()
            
            push_exercises = [
                ("Fekvenyomás", 4, 8),
                ("Mellről nyomás", 4, 10),
                ("Tricepsz letolás csigán", 3, 12),
                ("Oldalemelés", 3, 15)
            ]
            for idx, (name, sets, reps) in enumerate(push_exercises):
                eid = get_ex_id(name)
                if eid: db.add(PlanExercise(day_id=push_day.id, exercise_id=eid, order_index=idx+1, target_sets=sets, target_reps=reps))

            # Pull Nap (Hát, Bicepsz)
            pull_day = PlanDay(plan_id=ppl.id, name="Pull (Húzó)", order_index=2)
            db.add(pull_day)
            db.flush()

            pull_exercises = [
                ("Húzódzkodás", 4, 8),
                ("Evezés rúddal", 4, 10),
                ("Bicepsz állva rúddal", 3, 12),
                ("Kalapács bicepsz", 3, 12)
            ]
            for idx, (name, sets, reps) in enumerate(pull_exercises):
                eid = get_ex_id(name)
                if eid: db.add(PlanExercise(day_id=pull_day.id, exercise_id=eid, order_index=idx+1, target_sets=sets, target_reps=reps))

            # Legs Nap (Láb)
            legs_day = PlanDay(plan_id=ppl.id, name="Legs (Láb)", order_index=3)
            db.add(legs_day)
            db.flush()

            legs_exercises = [
                ("Guggolás", 4, 6),
                ("Lábtoló", 3, 10),
                ("Kitörés", 3, 12),
                ("Combhajlítás", 3, 12)
            ]
            for idx, (name, sets, reps) in enumerate(legs_exercises):
                eid = get_ex_id(name)
                if eid: db.add(PlanExercise(day_id=legs_day.id, exercise_id=eid, order_index=idx+1, target_sets=sets, target_reps=reps))

            # --- ARNOLD SPLIT ---
            arnold = WorkoutPlan(name="Arnold Split", description="Mell-Hát, Váll-Kar, Láb felosztás.", user_id=None)
            db.add(arnold)
            db.flush()

            # Chest/Back
            cb_day = PlanDay(plan_id=arnold.id, name="Chest & Back", order_index=1)
            db.add(cb_day)
            db.flush()
            
            cb_exercises = [
                ("Fekvenyomás", 4, 8),
                ("Húzódzkodás", 4, 8),
                ("Tárogatás", 3, 12),
                ("Evezés rúddal", 3, 10)
            ]
            for idx, (name, sets, reps) in enumerate(cb_exercises):
                eid = get_ex_id(name)
                if eid: db.add(PlanExercise(day_id=cb_day.id, exercise_id=eid, order_index=idx+1, target_sets=sets, target_reps=reps))

            # Shoulders/Arms
            sa_day = PlanDay(plan_id=arnold.id, name="Shoulders & Arms", order_index=2)
            db.add(sa_day)
            db.flush()

            sa_exercises = [
                ("Mellről nyomás", 4, 8),
                ("Bicepsz állva rúddal", 3, 10),
                ("Homlokra engedés", 3, 10),
                ("Oldalemelés", 3, 15)
            ]
            for idx, (name, sets, reps) in enumerate(sa_exercises):
                eid = get_ex_id(name)
                if eid: db.add(PlanExercise(day_id=sa_day.id, exercise_id=eid, order_index=idx+1, target_sets=sets, target_reps=reps))

            # Legs (Arnold) - Ugyanaz mint PPL-nél, de külön napként felvesszük
            al_day = PlanDay(plan_id=arnold.id, name="Legs", order_index=3)
            db.add(al_day)
            db.flush()

            for idx, (name, sets, reps) in enumerate(legs_exercises):
                eid = get_ex_id(name)
                if eid: db.add(PlanExercise(day_id=al_day.id, exercise_id=eid, order_index=idx+1, target_sets=sets, target_reps=reps))

        db.commit()
        print("Alap adatok sikeresen feltöltve!")

    except Exception as e:
        print(f"Hiba a seeding során: {e}")
        db.rollback()
    finally:
        db.close()


def bootstrap_database() -> None:
    """
    Ensures all tables exist and applies lightweight additive migrations for sqlite.
    This keeps local/dev startup resilient on a fresh or partially older database.
    """
    Base.metadata.create_all(bind=engine)
    seed_initial_data()

    if not engine.url.drivername.startswith("sqlite"):
        return

    _sqlite_add_column_if_missing("users", "is_email_verified BOOLEAN DEFAULT 1", "is_email_verified")
    _sqlite_add_column_if_missing("users", "email_verification_token VARCHAR", "email_verification_token")
    _sqlite_add_column_if_missing("users", "email_verification_sent_at DATETIME", "email_verification_sent_at")

    _sqlite_add_column_if_missing("muscle_groups", "user_id INTEGER", "user_id")
    _sqlite_add_column_if_missing("exercises", "user_id INTEGER", "user_id")
    _sqlite_add_column_if_missing("workout_blocks", "user_id INTEGER", "user_id")
