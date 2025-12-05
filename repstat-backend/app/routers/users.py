from fastapi import APIRouter, Depends

from app.core.auth import get_current_user
from app.schemas.user import UserRead
from app.models.user import User

router = APIRouter()


@router.get("/me", response_model=UserRead)
def read_current_user(current_user: User = Depends(get_current_user)):
    """
    Visszaadja a jelenleg bejelentkezett user adatait.
    Csak érvényes JWT tokennel érhető el.
    """
    return current_user
