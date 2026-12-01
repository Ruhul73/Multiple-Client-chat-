from datetime import datetime, timedelta, timezone
import threading
import uuid
from typing import Optional

import jwt
from pwdlib import PasswordHash

from app.core.config import get_settings

password_hasher = PasswordHash.recommended()

# In-memory token revocation store (jti -> exp timestamp) for clean logout semantics.
_revoked_tokens_lock = threading.Lock()
_revoked_tokens: dict[str, float] = {}


def utc_now() -> datetime:
    """Return timezone-aware current UTC datetime."""
    return datetime.now(timezone.utc)


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return password_hasher.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against its stored Argon2 hash."""
    return password_hasher.verify(plain_password, password_hash)


def create_access_token(subject: str, expires_delta: Optional[timedelta] = None) -> tuple[str, str]:
    """Create a signed JWT access token and return (token, jti)."""
    settings = get_settings()
    now = utc_now()
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    jti = str(uuid.uuid4())
    payload = {
        "sub": subject,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, jti


def decode_access_token(token: str) -> dict:
    """Decode and validate a JWT access token, checking revocation."""
    settings = get_settings()
    payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    jti = payload.get("jti")
    if jti and is_token_revoked(jti):
        raise jwt.InvalidTokenError("Token has been revoked")
    return payload


def revoke_token(jti: str, exp_timestamp: float) -> None:
    """Revoke a token JTI until its natural expiration."""
    now_ts = utc_now().timestamp()
    with _revoked_tokens_lock:
        # Prune expired entries opportunistically
        expired = [key for key, exp in _revoked_tokens.items() if exp <= now_ts]
        for key in expired:
            _revoked_tokens.pop(key, None)
        _revoked_tokens[jti] = exp_timestamp


def is_token_revoked(jti: str) -> bool:
    """Check whether a token JTI has been revoked."""
    now_ts = utc_now().timestamp()
    with _revoked_tokens_lock:
        exp = _revoked_tokens.get(jti)
        if exp is None:
            return False
        if exp <= now_ts:
            _revoked_tokens.pop(jti, None)
            return False
        return True
