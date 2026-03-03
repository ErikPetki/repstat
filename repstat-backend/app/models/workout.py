from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    ForeignKey,
    Float,
)
from sqlalchemy.orm import relationship

from app.models.planner import WorkoutPlan, PlanDay
from app.db.session import Base



class WorkoutSession(Base):
    __tablename__ = "workout_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    # Mikor volt az edzés (lehet külön a created_at-től)
    session_date = Column(DateTime, default=datetime.utcnow)

    # Opcionálisan összeköthetjük egy tervvel / nappal
    plan_id = Column(Integer, ForeignKey("workout_plans.id"), nullable=True)
    day_id = Column(Integer, ForeignKey("plan_days.id"), nullable=True)

    notes = Column(String, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    sets = relationship(
        "WorkoutSet",
        back_populates="session",
        cascade="all, delete-orphan",
    )
    plan = relationship("WorkoutPlan", lazy="joined")
    day = relationship("PlanDay", lazy="joined")

    @property
    def plan_name(self):
        return self.plan.name if self.plan else None

    @property
    def day_name(self):
        return self.day.name if self.day else None


class WorkoutSet(Base):
    __tablename__ = "workout_sets"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("workout_sessions.id"), nullable=False)
    exercise_id = Column(Integer, ForeignKey("exercises.id"), nullable=False)

    set_index = Column(Integer, default=1)  # hanyadik sorozat az adott gyakorlatból
    weight = Column(Float, nullable=True)
    reps = Column(Integer, nullable=True)

    rir = Column(Integer, nullable=True)  # "reps in reserve" – opcionális
    notes = Column(String, nullable=True)

    session = relationship("WorkoutSession", back_populates="sets")
    exercise = relationship("Exercise")
