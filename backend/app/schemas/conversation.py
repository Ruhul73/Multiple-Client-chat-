from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas import ensure_utc
from app.schemas.client import ClientOut
from app.schemas.message import MessageOut


class ConversationCreate(BaseModel):
    client_id: str = Field(..., min_length=1, max_length=36)


class MarkReadRequest(BaseModel):
    last_read_message_id: Optional[str] = Field(default=None, max_length=36)


class ReadStateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    conversation_id: str
    user_id: str
    last_read_message_id: Optional[str] = None
    last_read_at: datetime

    @field_validator("last_read_at", mode="before")
    @classmethod
    def _utc(cls, v: datetime) -> Optional[datetime]:
        return ensure_utc(v)


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    owner_user_id: str
    client_id: str
    status: str
    created_at: datetime
    updated_at: datetime
    last_message_at: Optional[datetime] = None
    client: ClientOut
    last_message: Optional[MessageOut] = None
    unread_count: int = 0

    @field_validator("created_at", "updated_at", "last_message_at", mode="before")
    @classmethod
    def _utc(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class ConversationListResponse(BaseModel):
    items: List[ConversationOut]
    total: int
