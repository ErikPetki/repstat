import os
from pydantic import BaseModel, EmailStr, ConfigDict, Field, field_validator


class UserBase(BaseModel):
    email: EmailStr


class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        has_upper = any(char.isupper() for char in value)
        has_lower = any(char.islower() for char in value)
        has_digit = any(char.isdigit() for char in value)

        if not (has_upper and has_lower and has_digit):
            raise ValueError(
                "A jelszó tartalmazzon kisbetűt, nagybetűt és számot."
            )
        return value

    @field_validator("email")
    @classmethod
    def validate_allowed_email(cls, value: str) -> str:
        # Környezeti változó: ADMIN_EMAIL=mail1@x.com,mail2@y.com
        raw = os.getenv("ADMIN_EMAIL", "petkierik@gmail.com")
        allowed_emails = {
            email.strip().lower()
            for email in raw.split(",")
            if email.strip()
        }

        if value.lower() not in allowed_emails:
            raise ValueError("A regisztráció jelenleg csak az adminisztrátor számára engedélyezett.")
        return value


class UserRead(UserBase):
    id: int

    # ez kell ahhoz, hogy ORM objektumból is tudjon tölteni
    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    sub: str | None = None  # ebben fogjuk a user emailjét / id-ját tárolni
