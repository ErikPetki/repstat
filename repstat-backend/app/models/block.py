from sqlalchemy import Column, Integer, String, ForeignKey, Text
from sqlalchemy.orm import relationship

from app.db.session import Base


class WorkoutBlock(Base):
    __tablename__ = "workout_blocks"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)

    exercises = relationship(
        "BlockExercise",
        back_populates="block",
        cascade="all, delete-orphan",
    )


class BlockExercise(Base):
    __tablename__ = "block_exercises"

    id = Column(Integer, primary_key=True, index=True)
    block_id = Column(Integer, ForeignKey("workout_blocks.id"), nullable=False)
    exercise_variant_id = Column(Integer, ForeignKey("exercise_variants.id"), nullable=False)

    order_index = Column(Integer, default=0)
    target_sets = Column(Integer, nullable=True)
    target_reps = Column(Integer, nullable=True)

    block = relationship("WorkoutBlock", back_populates="exercises")
    exercise_variant = relationship("ExerciseVariant")
