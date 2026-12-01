from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import client_ip, get_current_token_payload, get_current_user
from app.core.config import get_settings
from app.core.rate_limit import rate_limiter
from app.core.security import revoke_token
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    LoginRequest,
    LogoutResponse,
    RegisterRequest,
    UpdateProfileRequest,
    UserOut,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> AuthResponse:
    settings = get_settings()
    rate_limiter.check(
        f"auth:register:{client_ip(request)}",
        limit=settings.AUTH_RATE_LIMIT_PER_MINUTE,
    )
    return auth_service.register_user(db, payload)


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> AuthResponse:
    settings = get_settings()
    rate_limiter.check(
        f"auth:login:{client_ip(request)}",
        limit=settings.AUTH_RATE_LIMIT_PER_MINUTE,
    )
    return auth_service.authenticate_user(db, payload)


@router.post("/logout", response_model=LogoutResponse)
def logout(
    token_payload: dict = Depends(get_current_token_payload),
) -> LogoutResponse:
    jti = token_payload.get("jti")
    exp = float(token_payload.get("exp", 0))
    if jti:
        revoke_token(jti, exp)
    return LogoutResponse()


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)


@router.patch("/me", response_model=UserOut)
def update_me(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    updated = auth_service.update_user_profile(db, current_user, payload)
    return UserOut.model_validate(updated)
