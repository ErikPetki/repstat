from sqlalchemy import Column, Integer, String
from sqlalchemy.orm import relationship

from app.db.session import Base


class MuscleGroup(Base):
    __tablename__ = "muscle_groups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True, nullable=False)

    # ÚJ: Kapcsolat az alapgyakorlatokhoz
    exercise_bases = relationship(
        "ExerciseBase",
        back_populates="muscle_group",
        cascade="all, delete-orphan",
    )
