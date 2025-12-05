from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm   # ⬅ ÚJ
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.crud.user import get_user_by_email, create_user
from app.schemas.user import UserCreate, UserRead, Token   # ⬅ Token is kell
from app.core.security import verify_password, create_access_token  # ⬅ ÚJ


router = APIRouter()


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register_user(user_in: UserCreate, db: Session = Depends(get_db)):
    """
    Új felhasználó regisztrációja.
    - Ellenőrzi, hogy létezik-e már az email
    - Ha nem, létrehozza az új usert
    - A válaszban NEM szerepel jelszó, csak id + email
    """
    existing = get_user_by_email(db, user_in.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ezzel az email címmel már van regisztrált felhasználó.",
        )

    user = create_user(db, user_in)
    return user

@router.post("/login", response_model=Token)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """
    Bejelentkezés email + jelszó párossal.
    FONTOS: a form_data.username mezőben az email érkezik.
    """
    user = get_user_by_email(db, form_data.username)
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Hibás email vagy jelszó.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(subject=user.email)
    return {"access_token": access_token, "token_type": "bearer"}

