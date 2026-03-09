from datetime import datetime
from typing import List, Optional

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.exercise import Exercise
from app.models.workout import WorkoutSession, WorkoutSet
from app.schemas.workout import (
    WorkoutSessionCreate,
    WorkoutSetCreate,
    WorkoutSetUpdate,
)


# --------- WorkoutSession ---------


def create_session(
    db: Session,
    *,
    user_id: int,
    session_in: WorkoutSessionCreate,
) -> WorkoutSession:
    db_session = WorkoutSession(
        user_id=user_id,
        session_date=session_in.session_date,
        plan_id=session_in.plan_id,
        day_id=session_in.day_id,
        notes=session_in.notes,
    )
    db.add(db_session)
    db.commit()
    db.refresh(db_session)
    return db_session


def get_user_sessions(
    db: Session,
    *,
    user_id: int,
    limit: int = 50,
    skip: int = 0,
) -> List[WorkoutSession]:
    return (
        db.query(WorkoutSession)
        .filter(WorkoutSession.user_id == user_id)
        .order_by(WorkoutSession.session_date.desc(), WorkoutSession.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def get_session_by_id(
    db: Session,
    *,
    user_id: int,
    session_id: int,
) -> Optional[WorkoutSession]:
    return (
        db.query(WorkoutSession)
        .filter(
            WorkoutSession.id == session_id,
            WorkoutSession.user_id == user_id,
        )
        .first()
    )


# --------- WorkoutSet ---------


def create_set(
    db: Session,
    *,
    session: WorkoutSession,
    set_in: WorkoutSetCreate,
) -> WorkoutSet:
    def _build_set(*, set_index: int) -> WorkoutSet:
        return WorkoutSet(
            session_id=session.id,
            exercise_id=set_in.exercise_id,
            set_index=set_index,
            weight=set_in.weight,
            reps=set_in.reps,
            rir=set_in.rir,
            created_at=set_in.created_at or datetime.utcnow(),
            logged_at=set_in.logged_at or datetime.utcnow(),
            tempo=set_in.tempo,
            notes=set_in.notes,
        )

    # Client-provided index: strict mode, do not auto-shift.
    if set_in.set_index is not None:
        db_set = _build_set(set_index=set_in.set_index)
        db.add(db_set)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise ValueError("A megadott set_index már létezik ennél a gyakorlatnál ebben az edzésben.")
        db.refresh(db_set)
        return db_set

    # Auto-index mode with retry to avoid race conditions on concurrent inserts.
    for _ in range(3):
        max_index_row = (
            db.query(WorkoutSet.set_index)
            .filter(
                WorkoutSet.session_id == session.id,
                WorkoutSet.exercise_id == set_in.exercise_id,
            )
            .order_by(WorkoutSet.set_index.desc())
            .first()
        )
        next_index = ((max_index_row[0] or 0) + 1) if max_index_row else 1
        db_set = _build_set(set_index=next_index)
        db.add(db_set)
        try:
            db.commit()
            db.refresh(db_set)
            return db_set
        except IntegrityError:
            db.rollback()
            continue

    raise ValueError("Nem sikerült a szettet menteni ütközésmentesen. Próbáld újra.")


def get_session_sets(
    db: Session,
    *,
    session: WorkoutSession,
) -> List[WorkoutSet]:
    return (
        db.query(WorkoutSet)
        .filter(WorkoutSet.session_id == session.id)
        .order_by(WorkoutSet.set_index.asc(), WorkoutSet.id.asc())
        .all()
    )


def get_user_sets_for_analytics(
    db: Session,
    *,
    user_id: int,
    exercise_id: int | None = None,
    include_muscle_group: bool = False,
) -> list[tuple[WorkoutSet, WorkoutSession]]:
    load_option = joinedload(WorkoutSet.exercise)
    if include_muscle_group:
        load_option = load_option.joinedload(Exercise.muscle_group)

    query = (
        db.query(WorkoutSet, WorkoutSession)
        .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
        .filter(
            WorkoutSession.user_id == user_id,
            WorkoutSet.weight.isnot(None),
            WorkoutSet.reps.isnot(None),
        )
        .options(load_option)
    )
    if exercise_id is not None:
        query = query.filter(WorkoutSet.exercise_id == exercise_id)
    return query.all()


def get_set_by_id(
    db: Session,
    user_id: int,
    session_id: int,
    set_id: int,
) -> WorkoutSet | None:
    return (
        db.query(WorkoutSet)
        .join(WorkoutSession)
        .filter(
            WorkoutSet.id == set_id,
            WorkoutSession.id == session_id,
            WorkoutSession.user_id == user_id,
        )
        .first()
    )


def update_set(
    db: Session,
    db_set: WorkoutSet,
    set_in: WorkoutSetUpdate,
) -> WorkoutSet:
    db_set.exercise_id = set_in.exercise_id
    db_set.weight = set_in.weight
    db_set.reps = set_in.reps
    db_set.rir = set_in.rir
    db_set.created_at = set_in.created_at or db_set.created_at or datetime.utcnow()
    db_set.logged_at = set_in.logged_at or datetime.utcnow()
    db_set.tempo = set_in.tempo
    db_set.notes = set_in.notes

    db.commit()
    db.refresh(db_set)
    return db_set


def delete_set(
    db: Session,
    db_set: WorkoutSet,
) -> None:
    db.delete(db_set)
    db.commit()


def delete_session(
    db: Session,
    db_session: WorkoutSession,
) -> None:
    db.delete(db_session)
    db.commit()
