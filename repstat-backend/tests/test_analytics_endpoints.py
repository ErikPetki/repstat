from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.orm import Session

from app.models.exercise import Exercise
from app.models.muscle_group import MuscleGroup
from app.models.workout import WorkoutSession, WorkoutSet
from app.schemas.analytics import OneRMResponse, PRResponse, TrendResponse, WeeklyVolumeResponse


@pytest.fixture()
def analytics_seed(db_session: Session, test_user):
    def as_utc(dt: datetime) -> datetime:
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)

    mg_chest = MuscleGroup(name="Chest", user_id=test_user.id)
    mg_legs = MuscleGroup(name="Legs", user_id=test_user.id)
    db_session.add_all([mg_chest, mg_legs])
    db_session.flush()

    ex_bench = Exercise(name="Bench Press", muscle_group_id=mg_chest.id, user_id=test_user.id)
    ex_squat = Exercise(name="Squat", muscle_group_id=mg_legs.id, user_id=test_user.id)
    db_session.add_all([ex_bench, ex_squat])
    db_session.flush()

    session_logged = WorkoutSession(
        user_id=test_user.id,
        session_date=datetime.utcnow() - timedelta(days=10),
    )
    session_created = WorkoutSession(
        user_id=test_user.id,
        session_date=datetime.utcnow() - timedelta(days=9),
    )
    session_session_date = WorkoutSession(
        user_id=test_user.id,
        session_date=datetime.utcnow() - timedelta(days=8),
    )
    session_utcnow = WorkoutSession(
        user_id=test_user.id,
        session_date=None,  # Force utcnow fallback in analytics timestamp helper.
    )
    db_session.add_all([session_logged, session_created, session_session_date, session_utcnow])
    db_session.flush()

    set_logged = WorkoutSet(
        session_id=session_logged.id,
        exercise_id=ex_bench.id,
        set_index=1,
        weight=100,
        reps=5,
        logged_at=session_logged.session_date + timedelta(hours=1),
        created_at=session_logged.session_date + timedelta(minutes=20),
        rir=2,
        tempo="3-1-1",
    )
    set_created = WorkoutSet(
        session_id=session_created.id,
        exercise_id=ex_bench.id,
        set_index=1,
        weight=90,
        reps=8,
        logged_at=None,
        created_at=session_created.session_date + timedelta(hours=2),
        rir=1,
        tempo="2-1-1",
    )
    set_session_date = WorkoutSet(
        session_id=session_session_date.id,
        exercise_id=ex_squat.id,
        set_index=1,
        weight=120,
        reps=4,
        logged_at=None,
        created_at=None,
        rir=3,
        tempo="3:1:X:0",
    )
    set_utcnow = WorkoutSet(
        session_id=session_utcnow.id,
        exercise_id=ex_bench.id,
        set_index=2,
        weight=85,
        reps=10,
        logged_at=None,
        created_at=None,
        rir=2,
        tempo="3-0-1",
    )
    db_session.add_all([set_logged, set_created, set_session_date, set_utcnow])
    db_session.flush()

    expected_set_timestamp = {
        set_logged.id: as_utc(
            set_logged.logged_at
            or set_logged.created_at
            or session_logged.session_date
            or datetime.utcnow().replace(tzinfo=timezone.utc)
        ),
        set_created.id: as_utc(
            set_created.logged_at
            or set_created.created_at
            or session_created.session_date
            or datetime.utcnow().replace(tzinfo=timezone.utc)
        ),
        set_session_date.id: as_utc(
            set_session_date.logged_at
            or set_session_date.created_at
            or session_session_date.session_date
            or datetime.utcnow().replace(tzinfo=timezone.utc)
        ),
        set_utcnow.id: as_utc(
            set_utcnow.logged_at
            or set_utcnow.created_at
            or session_utcnow.session_date
            or datetime.utcnow().replace(tzinfo=timezone.utc)
        ),
    }

    payload = {
        "ex_bench_id": ex_bench.id,
        "ex_squat_id": ex_squat.id,
        "set_logged_id": set_logged.id,
        "set_created_id": set_created.id,
        "set_session_date_id": set_session_date.id,
        "set_utcnow_id": set_utcnow.id,
        "logged_expected_ts": expected_set_timestamp[set_logged.id],
        "created_expected_ts": expected_set_timestamp[set_created.id],
        "session_date_expected_ts": expected_set_timestamp[set_session_date.id],
        "utcnow_expected_ts": expected_set_timestamp[set_utcnow.id],
        "expected_best_volume": max(
            float((set_logged.weight or 0.0) * (set_logged.reps or 0)),
            float((set_utcnow.weight or 0.0) * (set_utcnow.reps or 0)),
        ),
        "expected_best_estimated_1rm": max(
            float((set_logged.weight or 0.0) * (1 + (set_logged.reps or 0) / 30.0)),
            float((set_created.weight or 0.0) * (1 + (set_created.reps or 0) / 30.0)),
            float((set_utcnow.weight or 0.0) * (1 + (set_utcnow.reps or 0) / 30.0)),
        ),
    }
    db_session.commit()
    return payload


@pytest.fixture()
def analytics_bulk_seed(db_session: Session, test_user):
    mg = MuscleGroup(name="Bulk MG", user_id=test_user.id)
    db_session.add(mg)
    db_session.flush()

    exercises = []
    for i in range(12):
        exercise = Exercise(name=f"Ex {i:02d}", muscle_group_id=mg.id, user_id=test_user.id)
        exercises.append(exercise)
    dense_exercise = Exercise(name="Ex Dense", muscle_group_id=mg.id, user_id=test_user.id)
    exercises.append(dense_exercise)
    db_session.add_all(exercises)
    db_session.flush()

    base_day = datetime(2026, 1, 5, 10, 0, 0)  # Monday for deterministic weekly buckets.

    # One point per exercise for exercise-level pagination tests.
    for idx, exercise in enumerate(exercises[:-1]):
        session = WorkoutSession(user_id=test_user.id, session_date=base_day + timedelta(hours=idx))
        db_session.add(session)
        db_session.flush()
        db_session.add(
            WorkoutSet(
                session_id=session.id,
                exercise_id=exercise.id,
                set_index=1,
                weight=60 + idx,
                reps=5,
                logged_at=base_day + timedelta(hours=idx, minutes=30),
                created_at=base_day + timedelta(hours=idx, minutes=20),
            )
        )

    # Dense exercise: 14 days, 2 points/day for downsampling tests.
    for day in range(14):
        day_ts = base_day + timedelta(days=day)
        session = WorkoutSession(user_id=test_user.id, session_date=day_ts)
        db_session.add(session)
        db_session.flush()
        db_session.add_all(
            [
                WorkoutSet(
                    session_id=session.id,
                    exercise_id=dense_exercise.id,
                    set_index=1,
                    weight=80 + day,
                    reps=5,
                    logged_at=day_ts + timedelta(hours=1),
                    created_at=day_ts + timedelta(minutes=20),
                ),
                WorkoutSet(
                    session_id=session.id,
                    exercise_id=dense_exercise.id,
                    set_index=2,
                    weight=90 + day,
                    reps=5,
                    logged_at=day_ts + timedelta(hours=2),
                    created_at=day_ts + timedelta(minutes=40),
                ),
            ]
        )

    db_session.commit()
    return {
        "dense_exercise_id": dense_exercise.id,
    }


def test_pr_endpoint_response_schema_and_fields(client, analytics_seed):
    response = client.get("/analytics/pr")
    assert response.status_code == 200

    parsed = PRResponse.model_validate(response.json())
    assert len(parsed.items) >= 2

    bench = next((item for item in parsed.items if item.exercise_id == analytics_seed["ex_bench_id"]), None)
    assert bench is not None
    assert bench.heaviest_weight == 100.0
    assert bench.max_reps == 10
    assert bench.best_volume == analytics_seed["expected_best_volume"]
    assert pytest.approx(bench.best_estimated_1rm or 0.0, rel=1e-3) == analytics_seed[
        "expected_best_estimated_1rm"
    ]


def test_one_rm_endpoint_response_schema_and_timestamp_fallback(client, analytics_seed):
    response = client.get("/analytics/1rm")
    assert response.status_code == 200

    payload = response.json()
    parsed = OneRMResponse.model_validate(payload)
    assert len(parsed.items) >= 2

    set_ts = {}
    for series in parsed.items:
        for point in series.points:
            set_ts[point.set_id] = point.timestamp

    assert set_ts[analytics_seed["set_logged_id"]] == analytics_seed["logged_expected_ts"]
    assert set_ts[analytics_seed["set_created_id"]] == analytics_seed["created_expected_ts"]
    assert set_ts[analytics_seed["set_session_date_id"]] == analytics_seed["session_date_expected_ts"]
    assert set_ts[analytics_seed["set_utcnow_id"]] == analytics_seed["utcnow_expected_ts"]

    first_series = payload["items"][0] if payload["items"] else None
    first_point = first_series["points"][0] if first_series and first_series.get("points") else None
    assert first_point is not None
    assert isinstance(first_point["timestamp"], str)
    assert first_point["timestamp"].endswith("Z")


def test_trend_endpoint_response_schema(client, analytics_seed):
    response = client.get("/analytics/trend")
    assert response.status_code == 200

    parsed = TrendResponse.model_validate(response.json())
    assert parsed.days == 90
    assert len(parsed.items) >= 2


def test_weekly_volume_endpoint_response_schema(client, analytics_seed):
    response = client.get("/analytics/weekly-volume")
    assert response.status_code == 200

    parsed = WeeklyVolumeResponse.model_validate(response.json())
    assert len(parsed.weekly_volume_per_exercise) >= 1
    assert len(parsed.weekly_volume_per_muscle_group) >= 1


def test_empty_pr_endpoint_returns_stable_shape(client):
    response = client.get("/analytics/pr")
    assert response.status_code == 200
    payload = response.json()
    parsed = PRResponse.model_validate(payload)
    assert parsed.items == []
    assert payload["items"] == []


def test_empty_one_rm_endpoint_returns_stable_shape(client):
    response = client.get("/analytics/1rm")
    assert response.status_code == 200
    payload = response.json()
    parsed = OneRMResponse.model_validate(payload)
    assert parsed.items == []
    assert payload["items"] == []


def test_empty_trend_endpoint_returns_stable_shape(client):
    response = client.get("/analytics/trend")
    assert response.status_code == 200
    payload = response.json()
    parsed = TrendResponse.model_validate(payload)
    assert parsed.items == []
    assert payload["items"] == []


def test_empty_weekly_volume_endpoint_returns_stable_shape(client):
    response = client.get("/analytics/weekly-volume")
    assert response.status_code == 200
    payload = response.json()
    parsed = WeeklyVolumeResponse.model_validate(payload)
    assert parsed.weekly_volume_per_exercise == []
    assert parsed.weekly_volume_per_muscle_group == []
    assert payload["weekly_volume_per_exercise"] == []
    assert payload["weekly_volume_per_muscle_group"] == []


def test_one_rm_pagination_with_cursor_and_cursor_token(client, analytics_bulk_seed):
    first = client.get("/analytics/1rm", params={"limit": 5, "offset": 0})
    assert first.status_code == 200
    payload_1 = first.json()
    parsed_1 = OneRMResponse.model_validate(payload_1)
    assert len(parsed_1.items) == 5
    assert parsed_1.next_cursor == 5
    assert parsed_1.next_cursor_token is not None

    ids_page_1 = [item.exercise_id for item in parsed_1.items]

    second_with_cursor = client.get("/analytics/1rm", params={"limit": 5, "cursor": parsed_1.next_cursor})
    assert second_with_cursor.status_code == 200
    parsed_2_cursor = OneRMResponse.model_validate(second_with_cursor.json())
    ids_page_2_cursor = [item.exercise_id for item in parsed_2_cursor.items]
    assert ids_page_2_cursor
    assert not set(ids_page_1).intersection(ids_page_2_cursor)

    second_with_token = client.get(
        "/analytics/1rm",
        params={"limit": 5, "cursor_token": parsed_1.next_cursor_token},
    )
    assert second_with_token.status_code == 200
    parsed_2_token = OneRMResponse.model_validate(second_with_token.json())
    ids_page_2_token = [item.exercise_id for item in parsed_2_token.items]
    assert ids_page_2_token == ids_page_2_cursor


def test_trend_pagination_with_cursor_token(client, analytics_bulk_seed):
    first = client.get("/analytics/trend", params={"limit": 4})
    assert first.status_code == 200
    payload_1 = first.json()
    parsed_1 = TrendResponse.model_validate(payload_1)
    assert len(parsed_1.items) == 4
    assert parsed_1.next_cursor_token is not None

    second = client.get(
        "/analytics/trend",
        params={"limit": 4, "cursor_token": parsed_1.next_cursor_token},
    )
    assert second.status_code == 200
    parsed_2 = TrendResponse.model_validate(second.json())
    assert parsed_2.items
    assert [item.exercise_id for item in parsed_1.items] != [item.exercise_id for item in parsed_2.items]


def test_one_rm_downsample_and_points_limit_are_deterministic(client, analytics_bulk_seed):
    dense_id = analytics_bulk_seed["dense_exercise_id"]

    raw = client.get("/analytics/1rm", params={"exercise_id": dense_id})
    assert raw.status_code == 200
    raw_payload = raw.json()
    raw_points = raw_payload["items"][0]["points"]
    assert len(raw_points) == 28
    assert raw_points[0]["timestamp"].endswith("Z")

    day = client.get("/analytics/1rm", params={"exercise_id": dense_id, "downsample": "day"})
    assert day.status_code == 200
    day_payload = day.json()
    day_points = day_payload["items"][0]["points"]
    assert len(day_points) == 14
    assert all(point["weight"] >= 90 for point in day_points)
    assert all(point["timestamp"].endswith("Z") for point in day_points)

    week = client.get("/analytics/1rm", params={"exercise_id": dense_id, "downsample": "week"})
    assert week.status_code == 200
    week_payload = week.json()
    week_points = week_payload["items"][0]["points"]
    assert len(week_points) == 2
    assert [point["weight"] for point in week_points] == [96.0, 103.0]

    limited = client.get(
        "/analytics/1rm",
        params={"exercise_id": dense_id, "downsample": "week", "points_limit": 1},
    )
    assert limited.status_code == 200
    limited_payload = limited.json()
    limited_points = limited_payload["items"][0]["points"]
    assert len(limited_points) == 1
    assert limited_points[0]["weight"] == 103.0


def test_trend_downsample_and_points_limit_are_deterministic(client, analytics_bulk_seed):
    dense_id = analytics_bulk_seed["dense_exercise_id"]

    week = client.get("/analytics/trend", params={"exercise_id": dense_id, "downsample": "week"})
    assert week.status_code == 200
    week_payload = week.json()
    week_points = week_payload["items"][0]["points"]
    assert len(week_points) == 2
    assert [point["weight"] for point in week_points] == [96.0, 103.0]
    assert all(point["timestamp"].endswith("Z") for point in week_points)

    limited = client.get(
        "/analytics/trend",
        params={"exercise_id": dense_id, "downsample": "week", "points_limit": 1},
    )
    assert limited.status_code == 200
    limited_payload = limited.json()
    limited_points = limited_payload["items"][0]["points"]
    assert len(limited_points) == 1
    assert limited_points[0]["weight"] == 103.0


def test_invalid_cursor_token_returns_422(client):
    response = client.get("/analytics/1rm", params={"cursor_token": "invalid-token"})
    assert response.status_code == 422


def test_last_performance_returns_latest_set_per_exercise(client, analytics_seed):
    response = client.get(
        "/analytics/last-performance",
        params=[("exercise_ids", analytics_seed["ex_bench_id"]), ("exercise_ids", analytics_seed["ex_squat_id"])],
    )
    assert response.status_code == 200
    payload = response.json()
    assert len(payload) == 2

    bench = next(item for item in payload if item["exercise_id"] == analytics_seed["ex_bench_id"])
    squat = next(item for item in payload if item["exercise_id"] == analytics_seed["ex_squat_id"])

    # Bench esetén a legfrissebb session-ben set_index=2 a "last" bejegyzés.
    assert bench["set_id"] == analytics_seed["set_utcnow_id"]
    assert bench["reps"] == 10
    assert bench["weight"] == 85.0
    assert isinstance(bench["session_date"], str)

    assert squat["set_id"] == analytics_seed["set_session_date_id"]
    assert squat["reps"] == 4
    assert squat["weight"] == 120.0


def test_weekly_volume_uses_session_date_for_week_buckets(client, db_session: Session, test_user):
    mg = MuscleGroup(name="Back", user_id=test_user.id)
    db_session.add(mg)
    db_session.flush()

    exercise = Exercise(name="Row", muscle_group_id=mg.id, user_id=test_user.id)
    db_session.add(exercise)
    db_session.flush()

    old_session_date = datetime.utcnow() - timedelta(days=40)
    session = WorkoutSession(user_id=test_user.id, session_date=old_session_date)
    db_session.add(session)
    db_session.flush()

    # Szándékosan "mai" logged_at, hogy ellenőrizzük: a bucketelés session_date alapján történik.
    db_session.add(
        WorkoutSet(
            session_id=session.id,
            exercise_id=exercise.id,
            set_index=1,
            weight=80,
            reps=8,
            logged_at=datetime.utcnow(),
            created_at=datetime.utcnow(),
        )
    )
    db_session.commit()

    response = client.get("/analytics/weekly-volume", params={"days": 365})
    assert response.status_code == 200
    payload = response.json()

    item = next((row for row in payload["weekly_volume_per_exercise"] if row["exercise_id"] == exercise.id), None)
    assert item is not None

    monday = (old_session_date - timedelta(days=old_session_date.weekday())).date().isoformat()
    assert item["week_start"] == monday
