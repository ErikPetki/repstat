from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    ForeignKey,
)
from sqlalchemy.orm import relationship

# FONTOS: ezt az importot úgy írd, ahogy a többi modelledben van!
# Pl. ha a User modellben ez van:
# from app.db.base_class import Base
# akkor itt is UGYANAZT használd.
from app.db.session import Base  # igazítsd a saját projekthez


class WorkoutPlan(Base):
    __tablename__ = "workout_plans"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    name = Column(String, nullable=False)
    description = Column(String, nullable=True)

    is_active = Column(Boolean, default=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # kapcsolatok
    days = relationship(
        "PlanDay",
        back_populates="plan",
        cascade="all, delete-orphan",
    )


class PlanDay(Base):
    __tablename__ = "plan_days"

    id = Column(Integer, primary_key=True, index=True)
    plan_id = Column(Integer, ForeignKey("workout_plans.id"), nullable=False)

    # pl. "Push", "Pull", "Legs", "Upper", "Lower"
    name = Column(String, nullable=False)

    # a sorrend a terven belül (1, 2, 3…)
    order_index = Column(Integer, default=0)

    plan = relationship("WorkoutPlan", back_populates="days")
    exercises = relationship(
        "PlanExercise",
        back_populates="day",
        cascade="all, delete-orphan",
    )


class PlanExercise(Base):
    __tablename__ = "plan_exercises"

    id = Column(Integer, primary_key=True, index=True)
    day_id = Column(Integer, ForeignKey("plan_days.id"), nullable=False)
    exercise_id = Column(Integer, ForeignKey("exercises.id"), nullable=False)

    # a sorrend a napon belül (1: első gyakorlat, 2: második, stb.)
    order_index = Column(Integer, default=0)

    # opcionális cél értékek – később My Workouts-nál lesznek hasznosak
    target_sets = Column(Integer, nullable=True)
    target_reps = Column(Integer, nullable=True)
    notes = Column(String, nullable=True)

    day = relationship("PlanDay", back_populates="exercises")
    # Exercise model már létezik az appban
    exercise = relationship("Exercise")
