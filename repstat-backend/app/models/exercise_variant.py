from sqlalchemy import Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship
from app.db.session import Base

class ExerciseVariant(Base):
    __tablename__ = "exercise_variants"

    id = Column(Integer, primary_key=True, index=True)

    exercise_base_id = Column(Integer, ForeignKey("exercise_bases.id"), nullable=False)
    equipment_id = Column(Integer, ForeignKey("equipments.id"), nullable=True) # Opcionális, ha saját testsúlyos

    properties = Column(String, nullable=True) # pl. "Ferde pad", "Szűk fogás" - egyszerűség kedvéért stringként, vagy külön tábla is lehetne később

    # Kapcsolatok
    exercise_base = relationship("ExerciseBase", back_populates="variants")
    equipment = relationship("Equipment", back_populates="exercise_variants")

    @property
    def full_name(self):
        parts = [self.exercise_base.name]
        if self.properties:
            parts.append(self.properties)
        if self.equipment:
            parts.append(f"({self.equipment.name})")
        return " ".join(parts)
