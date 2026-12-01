from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.rate_limit import rate_limiter
from app.db.session import get_db
from app.models.user import User
from app.schemas.conversation import (
    ConversationCreate,
    ConversationListResponse,
    ConversationOut,
    MarkReadRequest,
    ReadStateOut,
)
from app.schemas.message import MessageCreate, MessageListResponse, MessageOut
from app.services import conversation_service
from app.websocket.manager import connection_manager

router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.get("", response_model=ConversationListResponse)
def list_conversations(
    q: Optional[str] = Query(default=None, max_length=120),
    include_archived: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationListResponse:
    return conversation_service.list_conversations(
        db,
        owner_user_id=current_user.id,
        q=q,
        include_archived=include_archived,
    )


@router.post("", response_model=ConversationOut, status_code=status.HTTP_200_OK)
def create_or_open_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationOut:
    return conversation_service.create_or_open_conversation(
        db,
        owner_user_id=current_user.id,
        client_id=payload.client_id,
    )


@router.get("/{conversation_id}/messages", response_model=MessageListResponse)
def list_messages(
    conversation_id: str,
    limit: int = Query(default=40, ge=1, le=100),
    before_id: Optional[str] = Query(default=None, max_length=36),
    after_id: Optional[str] = Query(default=None, max_length=36),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageListResponse:
    return conversation_service.get_messages(
        db,
        owner_user_id=current_user.id,
        conversation_id=conversation_id,
        limit=limit,
        before_id=before_id,
        after_id=after_id,
    )


@router.post("/{conversation_id}/messages", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def send_message_rest(
    conversation_id: str,
    payload: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageOut:
    settings = get_settings()
    rate_limiter.check(
        f"msg:send:{current_user.id}",
        limit=settings.MESSAGE_RATE_LIMIT_PER_MINUTE,
    )
    msg_out, created = conversation_service.create_message(
        db,
        owner_user_id=current_user.id,
        conversation_id=conversation_id,
        payload=payload,
        sender_role="operator",
    )
    if created:
        await connection_manager.broadcast_to_user(
            current_user.id,
            {"type": "message:new", "message": msg_out.model_dump(mode="json")},
        )
    return msg_out


@router.patch("/{conversation_id}/read", response_model=ReadStateOut)
async def mark_read(
    conversation_id: str,
    payload: Optional[MarkReadRequest] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadStateOut:
    last_id = payload.last_read_message_id if payload else None
    state = conversation_service.mark_conversation_read(
        db,
        owner_user_id=current_user.id,
        conversation_id=conversation_id,
        last_read_message_id=last_id,
    )
    await connection_manager.broadcast_to_user(
        current_user.id,
        {
            "type": "conversation:read",
            "conversation_id": conversation_id,
            "last_read_message_id": state.last_read_message_id,
            "last_read_at": state.last_read_at.isoformat(),
        },
    )
    return state
