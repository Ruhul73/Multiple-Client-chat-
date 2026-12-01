from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password, utc_now, verify_password
from app.models.user import User
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UpdateProfileRequest, UserOut


def register_user(db: Session, payload: RegisterRequest) -> AuthResponse:
    """Create a new user account with Argon2id password hash and issue a bearer token."""
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        display_name=payload.display_name,
        email=payload.email,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token, _ = create_access_token(user.id)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


def authenticate_user(db: Session, payload: LoginRequest) -> AuthResponse:
    """Verify credentials and issue a bearer token."""
    user: Optional[User] = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token, _ = create_access_token(user.id)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


def update_user_profile(db: Session, user: User, payload: UpdateProfileRequest) -> User:
    """Update the authenticated user's display name."""
    user.display_name = payload.display_name
    user.updated_at = utc_now()
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
