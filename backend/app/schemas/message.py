from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas import ensure_utc


class MessageCreate(BaseModel):
    body: str = Field(..., min_length=1, max_length=4000)
    client_message_id: Optional[str] = Field(default=None, max_length=64)
    message_type: str = Field(default="text", max_length=32)

    @field_validator("body")
    @classmethod
    def validate_body(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message body cannot be empty")
        return cleaned

    @field_validator("message_type")
    @classmethod
    def validate_type(cls, v: str) -> str:
        if v not in {"text", "system"}:
            raise ValueError("Unsupported message_type")
        return v


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    sender_user_id: Optional[str] = None
    sender_role: str
    client_message_id: Optional[str] = None
    body: str
    message_type: str
    created_at: datetime
    edited_at: Optional[datetime] = None
    deleted_at: Optional[datetime] = None

    @field_validator("created_at", "edited_at", "deleted_at", mode="before")
    @classmethod
    def _utc(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class MessageListResponse(BaseModel):
    items: List[MessageOut]
    has_more: bool
    next_before_id: Optional[str] = None
