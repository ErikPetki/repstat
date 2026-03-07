from datetime import datetime, timedelta
import random

from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.models.planner import WorkoutPlan, PlanDay
from app.models.workout import WorkoutSession, WorkoutSet


def seed_demo_history_for_user(db: Session, user_id: int) -> int:
    """
    Seeds synthetic workout history for a user for easier UI testing.
    Returns number of created workout sessions.
    """
    existing = db.query(WorkoutSession).filter(WorkoutSession.user_id == user_id).first()
    if existing:
        return 0

    template_days = (
        db.query(PlanDay)
        .join(WorkoutPlan, PlanDay.plan_id == WorkoutPlan.id)
        .filter(WorkoutPlan.user_id.is_(None))
        .options(selectinload(PlanDay.exercises))
        .order_by(WorkoutPlan.name.asc(), PlanDay.order_index.asc(), PlanDay.id.asc())
        .all()
    )
    if not template_days:
        return 0

    day_templates = []
    for day in template_days:
        exercises = sorted(day.exercises, key=lambda ex: (ex.order_index, ex.id))
        if exercises:
            day_templates.append((day, exercises))

    if not day_templates:
        return 0

    # Limit feloldása 30-ról 1000-re
    count = max(1, min(int(settings.DEMO_HISTORY_WORKOUT_COUNT), 1000))
    now = datetime.utcnow()

    # Véletlenszerű napok generálása (hogy ne mindig minden 2. nap legyen)
    # Átlagosan 2.5 naponta edzés, kis szórással
    max_days_back = int(count * 2.5) + 10
    days_ago_list = sorted(random.sample(range(1, max_days_back), count), reverse=True)

    for i in range(count):
        day, exercises = day_templates[i % len(day_templates)]
        
        # Véletlenszerű dátum és időpont (06:00 - 21:59 között)
        days_ago = days_ago_list[i]
        session_date = (now - timedelta(days=days_ago)).replace(
            hour=random.randint(6, 21), 
            minute=random.randint(0, 59),
            second=0, 
            microsecond=0
        )

        session = WorkoutSession(
            user_id=user_id,
            session_date=session_date,
            plan_id=day.plan_id,
            day_id=day.id,
            notes=f"Demo edzés #{i + 1}",
        )
        db.add(session)
        db.flush()

        running_set_index = 1
        for ex_idx, plan_exercise in enumerate(exercises):
            target_reps = plan_exercise.target_reps or 10
            target_sets = plan_exercise.target_sets or 3
            capped_sets = max(2, min(target_sets, 4))
            base_weight = 20 + ((plan_exercise.exercise_id % 8) * 5) + (i * 0.75) + ex_idx

            for set_no in range(capped_sets):
                reps = max(4, target_reps - set_no)
                rir = max(0, 3 - set_no)
                db.add(
                    WorkoutSet(
                        session_id=session.id,
                        exercise_id=plan_exercise.exercise_id,
                        set_index=running_set_index,
                        weight=round(base_weight + (set_no * 2.5), 1),
                        reps=reps,
                        rir=rir,
                        notes=None,
                    )
                )
                running_set_index += 1

    return count
