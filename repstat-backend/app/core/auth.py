from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_db
from app.core.security import SECRET_KEY, ALGORITHM
from app.schemas.user import TokenData
from app.crud.user import get_user_by_email, get_user_by_id
from app.models.user import User

security = HTTPBearer(auto_error=False)


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    """
    Tokenből kinyeri az aktuális felhasználót.
    Ha bármi gond van a tokennel, 401-et dob.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Nem sikerült hitelesíteni a felhasználót.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    token = None
    if credentials is not None:
        token = credentials.credentials
    elif settings.ACCESS_COOKIE_NAME in request.cookies:
        token = request.cookies.get(settings.ACCESS_COOKIE_NAME)

    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        token_type: str | None = payload.get("type")
        if token_type and token_type != "access":
            raise credentials_exception
        subject: str | None = payload.get("sub")
        if subject is None:
            raise credentials_exception
        token_data = TokenData(sub=subject)
    except JWTError:
        raise credentials_exception

    user = None
    if token_data.sub is not None and token_data.sub.isdigit():
        user = get_user_by_id(db, int(token_data.sub))
    elif token_data.sub:
        # Backward compatibility: régebbi tokeneknél email volt a sub.
        user = get_user_by_email(db, token_data.sub)

    if user is None:
        raise credentials_exception

    return user
