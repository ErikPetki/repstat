from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_db
from app.core.rate_limit import create_rate_limiter
from app.core.security import (
    ALGORITHM,
    SECRET_KEY,
    create_access_token,
    create_email_verification_token,
    create_refresh_token,
    hash_token,
    verify_password,
)
from app.crud.user import (
    create_refresh_token_record,
    create_user,
    get_refresh_token_record,
    get_user_by_email,
    get_user_by_email_verification_token,
    get_user_by_id,
    mark_email_verified,
    normalize_email,
    revoke_refresh_token_record,
    set_email_verification_token,
)
from app.schemas.user import Token, UserCreate, UserRead
from app.services.demo_data import seed_demo_history_for_user


router = APIRouter()

# Brute-force protection (distributed with Redis when configured, otherwise in-memory fallback).
auth_rate_limiter = create_rate_limiter(
    backend=settings.AUTH_RATE_LIMIT_BACKEND,
    max_attempts=settings.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
    window_seconds=settings.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    redis_url=settings.AUTH_RATE_LIMIT_REDIS_URL,
)


def _is_request_secure(request: Request) -> bool:
    # Reverse proxy deployments usually forward scheme in this header.
    forwarded_proto = request.headers.get("x-forwarded-proto", "")
    if "https" in forwarded_proto.lower():
        return True
    return request.url.scheme == "https"


def _enforce_https_if_required(request: Request) -> None:
    if not settings.ENFORCE_HTTPS_AUTH:
        return
    if not _is_request_secure(request):
        raise HTTPException(
            status_code=400,
            detail="HTTPS is required for authentication endpoints.",
        )


def _set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    """Sets secure HttpOnly auth cookies while preserving same-site dev usability."""
    response.set_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite="lax",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(settings.ACCESS_COOKIE_NAME, path="/")
    response.delete_cookie(settings.REFRESH_COOKIE_NAME, path="/")


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register_user(
    user_in: UserCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Registers a new user.
    Optional email verification is controlled by REQUIRE_EMAIL_VERIFICATION.
    """
    _enforce_https_if_required(request)
    if not settings.ALLOW_PUBLIC_REGISTRATION:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A regisztráció le van tiltva ezen a környezeten.",
        )

    existing = get_user_by_email(db, user_in.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ezzel az email címmel már van regisztrált felhasználó.",
        )

    user = create_user(db, user_in)

    if settings.REQUIRE_EMAIL_VERIFICATION:
        user.is_email_verified = False
        token = create_email_verification_token()
        set_email_verification_token(db, user, token)

    if settings.SEED_DEMO_HISTORY:
        seed_demo_history_for_user(db, user.id)

    db.commit()
    db.refresh(user)
    return user


@router.get("/verify-email")
def verify_email(token: str, db: Session = Depends(get_db)):
    """Optional email verification endpoint for token-based confirmation."""
    user = get_user_by_email_verification_token(db, token)
    if not user:
        raise HTTPException(status_code=400, detail="Érvénytelen vagy lejárt ellenőrző token.")

    mark_email_verified(db, user)
    return {"message": "Email cím sikeresen megerősítve."}


@router.post("/login", response_model=Token)
def login(
    response: Response,
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """
    Login with email + password.
    Returns token body for backward compatibility, but also sets HttpOnly cookies.
    """
    _enforce_https_if_required(request)

    client_ip = request.client.host if request.client else "unknown"
    ip_email_key = f"{client_ip}:{normalize_email(form_data.username)}"

    rate = auth_rate_limiter.hit(ip_email_key)
    if not rate.allowed:
        raise HTTPException(
            status_code=429,
            detail="Túl sok sikertelen próbálkozás. Kérlek próbáld újra később.",
            headers={"Retry-After": str(rate.retry_after_seconds)},
        )

    email = normalize_email(form_data.username)
    allowed_emails = settings.auth_allowed_emails
    if allowed_emails and email not in allowed_emails:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ez az email cím nem jogosult belépésre.",
        )

    user = get_user_by_email(db, email)
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Hibás email vagy jelszó.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if settings.REQUIRE_EMAIL_VERIFICATION and not user.is_email_verified:
        raise HTTPException(
            status_code=403,
            detail="A belépéshez előbb erősítsd meg az email címedet.",
        )

    auth_rate_limiter.reset(ip_email_key)

    access_token = create_access_token(subject=str(user.id))
    refresh_token, refresh_expires_at = create_refresh_token(subject=str(user.id))
    create_refresh_token_record(
        db,
        user_id=user.id,
        token_hash=hash_token(refresh_token),
        expires_at=refresh_expires_at.replace(tzinfo=None),
    )

    _set_auth_cookies(response, access_token, refresh_token)
    return {"access_token": access_token, "token_type": "bearer"}


@router.post("/refresh", response_model=Token)
def refresh_access_token(
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
):
    """Rotates refresh token and issues a fresh access token pair."""
    _enforce_https_if_required(request)

    raw_refresh = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    if not raw_refresh:
        raise HTTPException(status_code=401, detail="Hiányzó refresh token.")

    try:
        payload = jwt.decode(raw_refresh, SECRET_KEY, algorithms=[ALGORITHM])
        token_type = payload.get("type")
        subject = payload.get("sub")
        if token_type != "refresh" or not subject:
            raise HTTPException(status_code=401, detail="Érvénytelen refresh token.")
    except JWTError:
        raise HTTPException(status_code=401, detail="Érvénytelen refresh token.")

    db_token = get_refresh_token_record(db, hash_token(raw_refresh))
    if not db_token:
        raise HTTPException(status_code=401, detail="Refresh token nem található.")

    if db_token.revoked_at is not None:
        raise HTTPException(status_code=401, detail="Refresh token visszavonva.")

    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    if db_token.expires_at <= now_naive:
        revoke_refresh_token_record(db, db_token)
        raise HTTPException(status_code=401, detail="Lejárt refresh token.")

    user = get_user_by_id(db, int(subject))
    if not user:
        revoke_refresh_token_record(db, db_token)
        raise HTTPException(status_code=401, detail="Felhasználó nem található.")

    revoke_refresh_token_record(db, db_token)

    access_token = create_access_token(subject=str(user.id))
    new_refresh, new_refresh_exp = create_refresh_token(subject=str(user.id))
    create_refresh_token_record(
        db,
        user_id=user.id,
        token_hash=hash_token(new_refresh),
        expires_at=new_refresh_exp.replace(tzinfo=None),
    )

    _set_auth_cookies(response, access_token, new_refresh)
    return {"access_token": access_token, "token_type": "bearer"}


@router.post("/logout", status_code=204)
def logout(response: Response, request: Request, db: Session = Depends(get_db)):
    """Logs out by revoking current refresh token and clearing cookies."""
    _enforce_https_if_required(request)

    raw_refresh = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    if raw_refresh:
        row = get_refresh_token_record(db, hash_token(raw_refresh))
        if row and row.revoked_at is None:
            revoke_refresh_token_record(db, row)

    _clear_auth_cookies(response)
    return
