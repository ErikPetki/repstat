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


class UserRead(UserBase):
    id: int

    # ez kell ahhoz, hogy ORM objektumból is tudjon tölteni
    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    sub: str | None = None  # ebben fogjuk a user emailjét / id-ját tárolni
