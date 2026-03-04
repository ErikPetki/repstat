from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.db.session import Base


class MuscleGroup(Base):
    __tablename__ = "muscle_groups"

    id = Column(Integer, primary_key=True, index=True)
    # Nullable for backward compatibility with legacy global records.
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    name = Column(String, index=True, nullable=False)

    # kapcsolódó gyakorlatok (Exercise)
    exercises = relationship(
        "Exercise",
        back_populates="muscle_group",
        cascade="all, delete-orphan",
    )
