from sqlalchemy import inspect, text

from app.db.base import Base  # noqa: F401 - ensures model metadata is fully loaded
from app.db.session import engine, SessionLocal
from app.core.config import settings
from app.core.security import get_password_hash
from app.models.muscle_group import MuscleGroup
from app.models.exercise import Exercise
from app.models.user import User
# Feltételezzük, hogy ezek a modellek léteznek az app/models/planner.py-ban
from app.models.planner import WorkoutPlan, PlanDay, PlanExercise
from app.models.workout import WorkoutSet
from app.services.demo_data import seed_demo_history_for_user


def _sqlite_add_column_if_missing(table_name: str, column_sql: str, column_name: str) -> None:
    inspector = inspect(engine)
    columns = {col["name"] for col in inspector.get_columns(table_name)}
    if column_name in columns:
        return

    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {column_sql}"))


def _sqlite_create_index_if_missing(table_name: str, index_name: str, columns_sql: str) -> None:
    inspector = inspect(engine)
    indexes = {idx["name"] for idx in inspector.get_indexes(table_name)}
    if index_name in indexes:
        return

    with engine.begin() as conn:
        conn.execute(text(f"CREATE INDEX {index_name} ON {table_name} ({columns_sql})"))


def _sqlite_create_unique_index_if_missing(table_name: str, index_name: str, columns_sql: str) -> None:
    inspector = inspect(engine)
    indexes = {idx["name"] for idx in inspector.get_indexes(table_name)}
    if index_name in indexes:
        return

    with engine.begin() as conn:
        conn.execute(text(f"CREATE UNIQUE INDEX {index_name} ON {table_name} ({columns_sql})"))


def _sqlite_normalize_set_indexes() -> None:
    db = SessionLocal()
    try:
        keys = db.query(WorkoutSet.session_id, WorkoutSet.exercise_id).distinct().all()
        changed = False
        for session_id, exercise_id in keys:
            sets = (
                db.query(WorkoutSet)
                .filter(
                    WorkoutSet.session_id == session_id,
                    WorkoutSet.exercise_id == exercise_id,
                )
                .order_by(WorkoutSet.set_index.asc(), WorkoutSet.id.asc())
                .all()
            )
            for idx, db_set in enumerate(sets, start=1):
                if db_set.set_index != idx:
                    db_set.set_index = idx
                    changed = True
        if changed:
            db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def seed_initial_data():
    db = SessionLocal()
    try:
        print("Alap adatok ellenőrzése / inicializálása...")
        strength_exercise_names = {
            "Fekvenyomás",
            "Guggolás",
            "Felhúzás",
            "Mellből nyomás",
        }

        # 1. Izomcsoportok létrehozása
        muscles = {
            "Mell": [
                "Fekvenyomás",
                "Fekvenyomás kézi súlyzóval",
                "Tárogatás",
                "Tolódzkodás",
                "Csigás összehúzás"
            ],
            "Hát": [
                "Húzódzkodás",
                "Evezés rúddal",
                "Lehúzás csigán",
                "Evezés kézi súlyzóval",
                "Felhúzás"
            ],
            "Láb": [
                "Guggolás",
                "Lábtoló",
                "Kitörés",
                "Combnyújtás",
                "Combhajlítás"
            ],
            "Váll": [
                "Mellből nyomás",
                "Oldalemelés",
                "Előre emelés",
                "Döntött törzsű oldalemelés",
                "Állig húzás"
            ],
            "Bicepsz": [
                "Bicepsz állva rúddal",
                "Kalapács bicepsz",
                "Scott pados bicepsz",
                "Koncentrált bicepsz",
                "Bicepsz ülve kézi súlyzóval"
            ],
            "Tricepsz": [
                "Tricepsz letolás csigán",
                "Homlokra engedés",
                "Szűk nyomás",
                "Lórúgás",
                "Egykezes tricepsz nyújtás fej felett"
            ],
            "Has": [
                "Hasprés",
                "Lábemelés",
                "Plank",
                "Harangozás",
                "Orosz twist"
            ]
        }

        for muscle_name, exercises in muscles.items():
            # Idempotens seed: csak a hiányzó rendszer izomcsoportot hozzuk létre.
            muscle_group = (
                db.query(MuscleGroup)
                .filter(
                    MuscleGroup.name == muscle_name,
                    MuscleGroup.user_id.is_(None),
                )
                .first()
            )
            if not muscle_group:
                muscle_group = MuscleGroup(name=muscle_name, user_id=None)
                db.add(muscle_group)
                db.flush()  # Hogy megkapjuk az ID-t

            # Gyakorlatok mentése ehhez az izomcsoporthoz
            for ex_name in exercises:
                existing_exercise = (
                    db.query(Exercise)
                    .filter(
                        Exercise.name == ex_name,
                        Exercise.user_id.is_(None),
                    )
                    .first()
                )
                if existing_exercise:
                    if ex_name in strength_exercise_names and not existing_exercise.is_strength_exercise:
                        existing_exercise.is_strength_exercise = True
                    continue
                exercise = Exercise(
                    name=ex_name,
                    muscle_group_id=muscle_group.id,
                    user_id=None,  # System data
                    is_strength_exercise=ex_name in strength_exercise_names,
                )
                db.add(exercise)
        
        db.flush() # Hogy a gyakorlatok ID-jai elérhetőek legyenek

        # 2. Alap edzéstervek létrehozása (PPL, Arnold)
        def get_ex_id(name):
            ex = (
                db.query(Exercise)
                .filter(Exercise.name == name, Exercise.user_id.is_(None))
                .first()
            )
            return ex.id if ex else None

        legs_exercises = [
            ("Guggolás", 4, 6),
            ("Lábtoló", 3, 10),
            ("Kitörés", 3, 12),
            ("Combhajlítás", 3, 12),
        ]

        ppl_exists = (
            db.query(WorkoutPlan)
            .filter(WorkoutPlan.name == "PPL", WorkoutPlan.user_id.is_(None))
            .first()
        )
        if not ppl_exists:
            print("PPL edzésterv létrehozása...")
            ppl = WorkoutPlan(name="PPL", description="Klasszikus felosztás: Nyomó, Húzó, Láb.", user_id=None)
            db.add(ppl)
            db.flush()

            push_day = PlanDay(plan_id=ppl.id, name="Push", order_index=1)
            db.add(push_day)
            db.flush()

            push_exercises = [
                ("Fekvenyomás", 4, 8),
                ("Mellből nyomás", 4, 10),
                ("Tricepsz letolás csigán", 3, 12),
                ("Oldalemelés", 3, 15),
            ]
            for idx, (name, sets, reps) in enumerate(push_exercises):
                eid = get_ex_id(name)
                if eid:
                    db.add(PlanExercise(day_id=push_day.id, exercise_id=eid, order_index=idx + 1, target_sets=sets, target_reps=reps))

            pull_day = PlanDay(plan_id=ppl.id, name="Pull", order_index=2)
            db.add(pull_day)
            db.flush()

            pull_exercises = [
                ("Felhúzás", 3, 5),
                ("Húzódzkodás", 4, 8),
                ("Evezés rúddal", 4, 10),
                ("Bicepsz állva rúddal", 3, 12),
                ("Kalapács bicepsz", 3, 12),
            ]
            for idx, (name, sets, reps) in enumerate(pull_exercises):
                eid = get_ex_id(name)
                if eid:
                    db.add(PlanExercise(day_id=pull_day.id, exercise_id=eid, order_index=idx + 1, target_sets=sets, target_reps=reps))

            legs_day = PlanDay(plan_id=ppl.id, name="Legs", order_index=3)
            db.add(legs_day)
            db.flush()

            for idx, (name, sets, reps) in enumerate(legs_exercises):
                eid = get_ex_id(name)
                if eid:
                    db.add(PlanExercise(day_id=legs_day.id, exercise_id=eid, order_index=idx + 1, target_sets=sets, target_reps=reps))

        arnold_exists = (
            db.query(WorkoutPlan)
            .filter(WorkoutPlan.name == "Arnold Split", WorkoutPlan.user_id.is_(None))
            .first()
        )
        if not arnold_exists:
            print("Arnold Split edzésterv létrehozása...")
            arnold = WorkoutPlan(name="Arnold Split", description="Mell-Hát, Váll-Kar, Láb felosztás.", user_id=None)
            db.add(arnold)
            db.flush()

            cb_day = PlanDay(plan_id=arnold.id, name="Chest & Back", order_index=1)
            db.add(cb_day)
            db.flush()

            cb_exercises = [
                ("Fekvenyomás", 4, 8),
                ("Húzódzkodás", 4, 8),
                ("Tárogatás", 3, 12),
                ("Evezés rúddal", 3, 10),
            ]
            for idx, (name, sets, reps) in enumerate(cb_exercises):
                eid = get_ex_id(name)
                if eid:
                    db.add(PlanExercise(day_id=cb_day.id, exercise_id=eid, order_index=idx + 1, target_sets=sets, target_reps=reps))

            sa_day = PlanDay(plan_id=arnold.id, name="Shoulders & Arms", order_index=2)
            db.add(sa_day)
            db.flush()

            sa_exercises = [
                ("Mellből nyomás", 4, 8),
                ("Bicepsz állva rúddal", 3, 10),
                ("Homlokra engedés", 3, 10),
                ("Oldalemelés", 3, 15),
            ]
            for idx, (name, sets, reps) in enumerate(sa_exercises):
                eid = get_ex_id(name)
                if eid:
                    db.add(PlanExercise(day_id=sa_day.id, exercise_id=eid, order_index=idx + 1, target_sets=sets, target_reps=reps))

            al_day = PlanDay(plan_id=arnold.id, name="Legs", order_index=3)
            db.add(al_day)
            db.flush()

            for idx, (name, sets, reps) in enumerate(legs_exercises):
                eid = get_ex_id(name)
                if eid:
                    db.add(PlanExercise(day_id=al_day.id, exercise_id=eid, order_index=idx + 1, target_sets=sets, target_reps=reps))

        # 3. Optional dev admin user (only when explicitly enabled for non-production usage).
        if settings.DEV_SEED_ADMIN_USER:
            admin_email = settings.DEV_ADMIN_EMAIL.strip().lower()
            admin_user = db.query(User).filter(User.email == admin_email).first()
            if not admin_user:
                print(f"Dev admin user ({admin_email}) létrehozva...")
                admin_user = User(
                    email=admin_email,
                    hashed_password=get_password_hash(settings.DEV_ADMIN_PASSWORD),
                    is_email_verified=True
                )
                db.add(admin_user)
                db.flush()

        if settings.SEED_DEMO_HISTORY:
            users = db.query(User).all()
            seeded_sessions = 0
            for user in users:
                seeded_sessions += seed_demo_history_for_user(db, user.id)
            if seeded_sessions:
                print(f"Demo history seed kész: {seeded_sessions} session.")

        db.commit()
        print("Alap adatok sikeresen feltöltve!")

    except Exception as e:
        print(f"Hiba a seeding során: {e}")
        db.rollback()
    finally:
        db.close()


def bootstrap_database(*, run_seed: bool = True) -> None:
    """
    Ensures all tables exist and applies lightweight additive migrations for sqlite.
    This keeps local/dev startup resilient on a fresh or partially older database.
    """
    Base.metadata.create_all(bind=engine)
    if engine.url.drivername.startswith("sqlite"):
        _sqlite_add_column_if_missing("users", "is_email_verified BOOLEAN DEFAULT 1", "is_email_verified")
        _sqlite_add_column_if_missing("users", "email_verification_token VARCHAR", "email_verification_token")
        _sqlite_add_column_if_missing("users", "email_verification_sent_at DATETIME", "email_verification_sent_at")

        _sqlite_add_column_if_missing("muscle_groups", "user_id INTEGER", "user_id")
        _sqlite_add_column_if_missing("exercises", "user_id INTEGER", "user_id")
        _sqlite_add_column_if_missing("exercises", "is_strength_exercise BOOLEAN DEFAULT 0", "is_strength_exercise")
        _sqlite_add_column_if_missing("workout_plans", "user_id INTEGER", "user_id")
        _sqlite_add_column_if_missing("plan_exercises", "superset_group_id INTEGER", "superset_group_id")
        _sqlite_add_column_if_missing("plan_exercises", "target_reps_min INTEGER", "target_reps_min")
        _sqlite_add_column_if_missing("plan_exercises", "target_reps_max INTEGER", "target_reps_max")
        _sqlite_add_column_if_missing("plan_exercises", "target_rir INTEGER", "target_rir")
        _sqlite_add_column_if_missing("plan_exercises", "target_rest_seconds INTEGER", "target_rest_seconds")
        _sqlite_add_column_if_missing("workout_sets", "created_at DATETIME", "created_at")
        _sqlite_add_column_if_missing("workout_sets", "logged_at DATETIME", "logged_at")
        _sqlite_add_column_if_missing("workout_sets", "tempo VARCHAR", "tempo")

        _sqlite_create_index_if_missing("workout_sets", "ix_workout_sets_exercise_id", "exercise_id")
        _sqlite_create_index_if_missing("workout_sets", "ix_workout_sets_logged_at", "logged_at")
        _sqlite_create_index_if_missing(
            "workout_sets",
            "ix_workout_sets_exercise_id_logged_at",
            "exercise_id, logged_at",
        )
        _sqlite_create_index_if_missing(
            "workout_sets",
            "ix_workout_sets_session_id_set_index_id",
            "session_id, set_index, id",
        )
        _sqlite_normalize_set_indexes()
        _sqlite_create_unique_index_if_missing(
            "workout_sets",
            "uq_workout_sets_session_exercise_set_index",
            "session_id, exercise_id, set_index",
        )
        _sqlite_create_index_if_missing("workout_sessions", "ix_workout_sessions_user_id", "user_id")
        _sqlite_create_index_if_missing("workout_sessions", "ix_workout_sessions_session_date", "session_date")
        _sqlite_create_index_if_missing(
            "workout_sessions",
            "ix_workout_sessions_user_id_session_date_id",
            "user_id, session_date DESC, id DESC",
        )

    if run_seed:
        seed_initial_data()
