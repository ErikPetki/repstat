from sqlalchemy import Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship
from app.db.session import Base

class ExerciseBase(Base):
    __tablename__ = "exercise_bases"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True, nullable=False) # pl. "Fekvenyomás"

    muscle_group_id = Column(Integer, ForeignKey("muscle_groups.id"), nullable=False)

    muscle_group = relationship("MuscleGroup", back_populates="exercise_bases")
    variants = relationship("ExerciseVariant", back_populates="exercise_base", cascade="all, delete-orphan")
