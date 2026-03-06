from sqlalchemy import Boolean, Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship

from app.db.session import Base


class Exercise(Base):
    __tablename__ = "exercises"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True, nullable=False)
    # Nullable for backward compatibility with legacy global records.
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)

    muscle_group_id = Column(Integer, ForeignKey("muscle_groups.id"), nullable=False)
    is_strength_exercise = Column(Boolean, nullable=False, default=False, server_default="0")

    # kapcsolat visszafelé
    muscle_group = relationship("MuscleGroup", back_populates="exercises")
