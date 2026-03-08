from sqlalchemy.orm import Session

from app.models.user import User
from app.models.refresh_token import RefreshToken
from app.schemas.user import UserCreate
from app.core.security import get_password_hash


def normalize_email(email: str) -> str:
    return email.strip().lower()


def get_user_by_email(db: Session, email: str) -> User | None:
    """Felhasználó lekérése email alapján."""
    return db.query(User).filter(User.email == normalize_email(email)).first()


def get_user_by_id(db: Session, user_id: int) -> User | None:
    """Felhasználó lekérése id alapján."""
    return db.query(User).filter(User.id == user_id).first()


def create_user(db: Session, user_in: UserCreate) -> User:
    """Új felhasználó létrehozása, jelszó hash-eléssel."""
    db_user = User(
        email=normalize_email(user_in.email),
        hashed_password=get_password_hash(user_in.password),
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


def set_email_verification_token(
    db: Session, user: User, token: str | None
) -> User:
    user.email_verification_token = token
    db.commit()
    db.refresh(user)
    return user


def mark_email_verified(db: Session, user: User) -> User:
    user.is_email_verified = True
    user.email_verification_token = None
    db.commit()
    db.refresh(user)
    return user


def get_user_by_email_verification_token(db: Session, token: str) -> User | None:
    return (
        db.query(User)
        .filter(User.email_verification_token == token)
        .first()
    )


def create_refresh_token_record(
    db: Session,
    *,
    user_id: int,
    token_hash: str,
    expires_at,
) -> RefreshToken:
    row = RefreshToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def get_refresh_token_record(db: Session, token_hash: str) -> RefreshToken | None:
    return (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == token_hash)
        .first()
    )


def revoke_refresh_token_record(db: Session, row: RefreshToken) -> None:
    from datetime import datetime

    row.revoked_at = datetime.utcnow()
    db.commit()
