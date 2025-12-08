from sqlalchemy import Boolean, Column, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.db.session import Base


class Exercise(Base):
    __tablename__ = "exercises"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True, nullable=False)

    muscle_group_id = Column(Integer, ForeignKey("muscle_groups.id"), nullable=False)
    is_favorite = Column(Boolean, default=False)

    # kapcsolat visszafelé
    muscle_group = relationship("MuscleGroup", back_populates="exercises")
