from sqlalchemy import Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship

from app.db.session import Base


class Exercise(Base):
    __tablename__ = "exercises"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True, nullable=False)

    muscle_group_id = Column(Integer, ForeignKey("muscle_groups.id"), nullable=False)

    # kapcsolat visszafelé
    muscle_group = relationship("MuscleGroup", back_populates="exercises")
