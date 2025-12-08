from app.db.session import Base

# modellek importálása, hogy a Base lássa őket
from app.models.user import User
from app.models.muscle_group import MuscleGroup
# from app.models.exercise import Exercise  <- Törölve
from app.models.exercise_base import ExerciseBase
from app.models.exercise_variant import ExerciseVariant
from app.models.equipment import Equipment
from app.models.planner import WorkoutPlan, PlanDay, PlanExercise
from app.models.workout import WorkoutSession, WorkoutSet
from app.models.block import WorkoutBlock, BlockExercise
