from datetime import datetime, timedelta
import random
import math

from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.models.planner import WorkoutPlan, PlanDay
from app.models.workout import WorkoutSession, WorkoutSet
from app.models.exercise import Exercise


def seed_demo_history_for_user(db: Session, user_id: int) -> int:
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

    exercise_rows = db.query(Exercise.id, Exercise.name, Exercise.is_strength_exercise).all()
    strength_map = {e.id: e.is_strength_exercise for e in exercise_rows}
    name_map = {e.name: e.id for e in exercise_rows}

    strength_max = {
        name_map.get("Fekvenyomás"): 160,
        name_map.get("Guggolás"): 200,
        name_map.get("Felhúzás"): 240,
        name_map.get("Mellből nyomás"): 110,
    }

    exercise_max = {}
    for e in exercise_rows:
        if e.id in strength_max and strength_max[e.id]:
            exercise_max[e.id] = strength_max[e.id]
        else:
            exercise_max[e.id] = random.uniform(25, 70)

    exercise_start = {
        ex_id: random.uniform(max_w * 0.45, max_w * 0.55)
        for ex_id, max_w in exercise_max.items()
    }

    now = datetime.utcnow()

    # --- HETI EDZÉSGYAKORISÁG PERIODIZÁCIÓ ---
    weeks_count = 52
    days_ago_list = []
    for w in range(weeks_count):
        # 4 hetes ciklusok a volumen variálására
        cycle_week = w % 4
        if cycle_week == 0: sessions_this_week = 3   # Base
        elif cycle_week == 1: sessions_this_week = 4 # High volume
        elif cycle_week == 2: sessions_this_week = 3 # Base
        else: sessions_this_week = 2                 # Deload / Recovery
        
        # Kis véletlenszerűség, hogy ne legyen túl gépies
        if random.random() < 0.2:
            sessions_this_week += random.choice([-1, 1])
            sessions_this_week = max(2, min(5, sessions_this_week))

        for s in range(sessions_this_week):
            days_ago = (weeks_count - w) * 7 - random.randint(0, 6)
            days_ago_list.append(days_ago)
    days_ago_list = sorted(days_ago_list, reverse=True)
    count = min(len(days_ago_list), 1000)

    def round_plate(w):
        return round(w / 2.5) * 2.5

    sessions_created = 0

    for i in range(count):
        day, exercises = day_templates[i % len(day_templates)]

        # Session dátum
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
            notes=f"Demo edzés #{i + 1}"
        )
        db.add(session)
        db.flush()

        running_set_index = 1
        for plan_exercise in exercises:
            ex_id = plan_exercise.exercise_id
            target_reps = plan_exercise.target_reps or 10
            target_sets = plan_exercise.target_sets or 3
            capped_sets = max(2, min(target_sets, 4))

            max_w = exercise_max.get(ex_id, 50)
            start_w = exercise_start.get(ex_id, max_w * 0.6)

            # Progresszió számítása (múltból a jelenbe)
            # days_ago: 365 -> 0, tehát (total - days_ago) nő
            total_span_days = weeks_count * 7
            progress_ratio = max(0.0, min(1.0, (total_span_days - days_ago) / total_span_days))
            
            # Lineáris fejlődés start_w-től max_w-ig
            target_weight = start_w + (max_w - start_w) * progress_ratio
            
            # Periodizáció: Minden 6. hét deload (könnyített)
            week_idx = int((total_span_days - days_ago) / 7)
            is_deload = (week_idx % 6) == 5
            
            # Hullámzó terhelés (Wave loading) - Szinuszos ingadozás a súlyokban is
            # Ez megtöri a lineáris unalmat
            wave_factor = 1.0 + 0.05 * math.sin(week_idx * 0.5)
            
            if is_deload:
                target_weight *= 0.70  # Deload héten jelentősen kisebb súly
                capped_sets = max(2, capped_sets - 1) # És kevesebb szett a volumen csökkentéséhez
            else:
                target_weight *= wave_factor

            # Napi forma ingadozás (+- 5%)
            daily_factor = random.uniform(0.95, 1.05)
            base_weight = target_weight * daily_factor
            base_weight = max(5, base_weight)

            if strength_map.get(ex_id):
                top_weight = round_plate(base_weight)
                top_reps = max(3, min(6, target_reps + random.randint(-1, 1)))
                for set_no in range(capped_sets):
                    if set_no == 0:
                        weight = top_weight
                        reps = top_reps
                        rir = random.randint(1, 2)
                    else:
                        weight = round_plate(top_weight * random.uniform(0.88, 0.92))
                        reps = top_reps + random.randint(2, 4)
                        rir = random.randint(2, 4)
                    db.add(
                        WorkoutSet(
                            session_id=session.id,
                            exercise_id=ex_id,
                            set_index=running_set_index,
                            weight=weight,
                            reps=reps,
                            rir=rir,
                            notes=None,
                        )
                    )
                    running_set_index += 1
            else:
                base_weight = round_plate(base_weight * 0.7)
                for _ in range(capped_sets):
                    weight = round_plate(base_weight + random.uniform(-2.5, 2.5))
                    reps = max(8, min(15, target_reps + random.randint(-2, 2)))
                    rir = random.randint(1, 3)
                    db.add(
                        WorkoutSet(
                            session_id=session.id,
                            exercise_id=ex_id,
                            set_index=running_set_index,
                            weight=weight,
                            reps=reps,
                            rir=rir,
                            notes=None,
                        )
                    )
                    running_set_index += 1

        sessions_created += 1

    return sessions_created
