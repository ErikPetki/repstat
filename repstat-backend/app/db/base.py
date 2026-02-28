from app.db.session import Base

# modellek importálása, hogy a Base lássa őket
from app.models.user import User
from app.models.muscle_group import MuscleGroup
from app.models.exercise import Exercise
from app.models.planner import WorkoutPlan, PlanDay, PlanExercise
from app.models.workout import WorkoutSession, WorkoutSet
from app.models.block import WorkoutBlock, BlockExercise
from app.models.refresh_token import RefreshToken
