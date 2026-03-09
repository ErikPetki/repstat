"""Initial schema

Revision ID: 20260309_0001
Revises:
Create Date: 2026-03-09 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "20260309_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("email", sa.String(), nullable=False),
        sa.Column("hashed_password", sa.String(), nullable=False),
        sa.Column("is_email_verified", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("email_verification_token", sa.String(), nullable=True),
        sa.Column("email_verification_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_id", "users", ["id"], unique=False)

    op.create_table(
        "muscle_groups",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_muscle_groups_id", "muscle_groups", ["id"], unique=False)
    op.create_index("ix_muscle_groups_name", "muscle_groups", ["name"], unique=False)
    op.create_index("ix_muscle_groups_user_id", "muscle_groups", ["user_id"], unique=False)

    op.create_table(
        "workout_blocks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_workout_blocks_id", "workout_blocks", ["id"], unique=False)
    op.create_index("ix_workout_blocks_user_id", "workout_blocks", ["user_id"], unique=False)

    op.create_table(
        "workout_plans",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_workout_plans_id", "workout_plans", ["id"], unique=False)

    op.create_table(
        "exercises",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("muscle_group_id", sa.Integer(), nullable=False),
        sa.Column("is_strength_exercise", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.ForeignKeyConstraint(["muscle_group_id"], ["muscle_groups.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_exercises_id", "exercises", ["id"], unique=False)
    op.create_index("ix_exercises_name", "exercises", ["name"], unique=False)
    op.create_index("ix_exercises_user_id", "exercises", ["user_id"], unique=False)

    op.create_table(
        "refresh_tokens",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("revoked_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_refresh_tokens_id", "refresh_tokens", ["id"], unique=False)
    op.create_index("ix_refresh_tokens_token_hash", "refresh_tokens", ["token_hash"], unique=True)
    op.create_index("ix_refresh_tokens_user_id", "refresh_tokens", ["user_id"], unique=False)

    op.create_table(
        "block_exercises",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("block_id", sa.Integer(), nullable=False),
        sa.Column("exercise_id", sa.Integer(), nullable=False),
        sa.Column("order_index", sa.Integer(), nullable=True),
        sa.Column("target_sets", sa.Integer(), nullable=True),
        sa.Column("target_reps", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["block_id"], ["workout_blocks.id"]),
        sa.ForeignKeyConstraint(["exercise_id"], ["exercises.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_block_exercises_id", "block_exercises", ["id"], unique=False)

    op.create_table(
        "plan_days",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("plan_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("order_index", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["plan_id"], ["workout_plans.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_plan_days_id", "plan_days", ["id"], unique=False)

    op.create_table(
        "workout_sessions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("session_date", sa.DateTime(), nullable=True),
        sa.Column("plan_id", sa.Integer(), nullable=True),
        sa.Column("day_id", sa.Integer(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["day_id"], ["plan_days.id"]),
        sa.ForeignKeyConstraint(["plan_id"], ["workout_plans.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_workout_sessions_id", "workout_sessions", ["id"], unique=False)
    op.create_index(
        "ix_workout_sessions_user_id_session_date_id",
        "workout_sessions",
        ["user_id", "session_date", "id"],
        unique=False,
    )
    op.create_index("ix_workout_sessions_session_date", "workout_sessions", ["session_date"], unique=False)
    op.create_index("ix_workout_sessions_user_id", "workout_sessions", ["user_id"], unique=False)

    op.create_table(
        "plan_exercises",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("day_id", sa.Integer(), nullable=False),
        sa.Column("exercise_id", sa.Integer(), nullable=False),
        sa.Column("order_index", sa.Integer(), nullable=True),
        sa.Column("target_sets", sa.Integer(), nullable=True),
        sa.Column("target_reps", sa.Integer(), nullable=True),
        sa.Column("target_reps_min", sa.Integer(), nullable=True),
        sa.Column("target_reps_max", sa.Integer(), nullable=True),
        sa.Column("target_rir", sa.Integer(), nullable=True),
        sa.Column("target_rest_seconds", sa.Integer(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("superset_group_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["day_id"], ["plan_days.id"]),
        sa.ForeignKeyConstraint(["exercise_id"], ["exercises.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_plan_exercises_id", "plan_exercises", ["id"], unique=False)
    op.create_index("ix_plan_exercises_superset_group_id", "plan_exercises", ["superset_group_id"], unique=False)

    op.create_table(
        "workout_sets",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("session_id", sa.Integer(), nullable=False),
        sa.Column("exercise_id", sa.Integer(), nullable=False),
        sa.Column("set_index", sa.Integer(), nullable=True),
        sa.Column("weight", sa.Float(), nullable=True),
        sa.Column("reps", sa.Integer(), nullable=True),
        sa.Column("rir", sa.Integer(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("logged_at", sa.DateTime(), nullable=True),
        sa.Column("tempo", sa.String(), nullable=True),
        sa.ForeignKeyConstraint(["exercise_id"], ["exercises.id"]),
        sa.ForeignKeyConstraint(["session_id"], ["workout_sessions.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "session_id",
            "exercise_id",
            "set_index",
            name="uq_workout_sets_session_exercise_set_index",
        ),
    )
    op.create_index("ix_workout_sets_id", "workout_sets", ["id"], unique=False)
    op.create_index("ix_workout_sets_exercise_id", "workout_sets", ["exercise_id"], unique=False)
    op.create_index("ix_workout_sets_logged_at", "workout_sets", ["logged_at"], unique=False)
    op.create_index(
        "ix_workout_sets_exercise_id_logged_at",
        "workout_sets",
        ["exercise_id", "logged_at"],
        unique=False,
    )
    op.create_index(
        "ix_workout_sets_session_id_set_index_id",
        "workout_sets",
        ["session_id", "set_index", "id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_workout_sets_session_id_set_index_id", table_name="workout_sets")
    op.drop_index("ix_workout_sets_exercise_id_logged_at", table_name="workout_sets")
    op.drop_index("ix_workout_sets_logged_at", table_name="workout_sets")
    op.drop_index("ix_workout_sets_exercise_id", table_name="workout_sets")
    op.drop_index("ix_workout_sets_id", table_name="workout_sets")
    op.drop_table("workout_sets")

    op.drop_index("ix_plan_exercises_superset_group_id", table_name="plan_exercises")
    op.drop_index("ix_plan_exercises_id", table_name="plan_exercises")
    op.drop_table("plan_exercises")

    op.drop_index("ix_workout_sessions_user_id", table_name="workout_sessions")
    op.drop_index("ix_workout_sessions_session_date", table_name="workout_sessions")
    op.drop_index("ix_workout_sessions_user_id_session_date_id", table_name="workout_sessions")
    op.drop_index("ix_workout_sessions_id", table_name="workout_sessions")
    op.drop_table("workout_sessions")

    op.drop_index("ix_plan_days_id", table_name="plan_days")
    op.drop_table("plan_days")

    op.drop_index("ix_block_exercises_id", table_name="block_exercises")
    op.drop_table("block_exercises")

    op.drop_index("ix_refresh_tokens_user_id", table_name="refresh_tokens")
    op.drop_index("ix_refresh_tokens_token_hash", table_name="refresh_tokens")
    op.drop_index("ix_refresh_tokens_id", table_name="refresh_tokens")
    op.drop_table("refresh_tokens")

    op.drop_index("ix_exercises_user_id", table_name="exercises")
    op.drop_index("ix_exercises_name", table_name="exercises")
    op.drop_index("ix_exercises_id", table_name="exercises")
    op.drop_table("exercises")

    op.drop_index("ix_workout_plans_id", table_name="workout_plans")
    op.drop_table("workout_plans")

    op.drop_index("ix_workout_blocks_user_id", table_name="workout_blocks")
    op.drop_index("ix_workout_blocks_id", table_name="workout_blocks")
    op.drop_table("workout_blocks")

    op.drop_index("ix_muscle_groups_user_id", table_name="muscle_groups")
    op.drop_index("ix_muscle_groups_name", table_name="muscle_groups")
    op.drop_index("ix_muscle_groups_id", table_name="muscle_groups")
    op.drop_table("muscle_groups")

    op.drop_index("ix_users_id", table_name="users")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
