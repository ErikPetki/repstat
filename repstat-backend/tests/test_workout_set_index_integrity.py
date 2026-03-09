from sqlalchemy.orm import Session

from app.crud import workout as workout_crud
from app.models.exercise import Exercise
from app.models.muscle_group import MuscleGroup
from app.schemas.workout import WorkoutSessionCreate, WorkoutSetCreate


def test_create_set_auto_increments_set_index(db_session: Session, test_user):
    mg = MuscleGroup(name="Test MG", user_id=test_user.id)
    db_session.add(mg)
    db_session.flush()

    ex = Exercise(name="Test Exercise", muscle_group_id=mg.id, user_id=test_user.id)
    db_session.add(ex)
    db_session.flush()

    session = workout_crud.create_session(
        db_session,
        user_id=test_user.id,
        session_in=WorkoutSessionCreate(),
    )

    set_1 = workout_crud.create_set(
        db_session,
        session=session,
        set_in=WorkoutSetCreate(exercise_id=ex.id, weight=80, reps=5),
    )
    set_2 = workout_crud.create_set(
        db_session,
        session=session,
        set_in=WorkoutSetCreate(exercise_id=ex.id, weight=82.5, reps=5),
    )

    assert set_1.set_index == 1
    assert set_2.set_index == 2


def test_create_set_rejects_duplicate_explicit_set_index(db_session: Session, test_user):
    mg = MuscleGroup(name="Test MG 2", user_id=test_user.id)
    db_session.add(mg)
    db_session.flush()

    ex = Exercise(name="Test Exercise 2", muscle_group_id=mg.id, user_id=test_user.id)
    db_session.add(ex)
    db_session.flush()

    session = workout_crud.create_session(
        db_session,
        user_id=test_user.id,
        session_in=WorkoutSessionCreate(),
    )

    workout_crud.create_set(
        db_session,
        session=session,
        set_in=WorkoutSetCreate(exercise_id=ex.id, set_index=1, weight=60, reps=8),
    )

    try:
        workout_crud.create_set(
            db_session,
            session=session,
            set_in=WorkoutSetCreate(exercise_id=ex.id, set_index=1, weight=62.5, reps=8),
        )
        assert False, "Expected duplicate set_index to raise ValueError."
    except ValueError as error:
        assert "set_index" in str(error)
