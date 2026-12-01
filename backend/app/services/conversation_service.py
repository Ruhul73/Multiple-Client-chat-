from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.security import utc_now
from app.models.client import Client
from app.models.conversation import Conversation
from app.models.message import Message
from app.models.read_state import ConversationReadState
from app.schemas.client import ClientOut
from app.schemas.conversation import ConversationListResponse, ConversationOut, ReadStateOut
from app.schemas.message import MessageCreate, MessageListResponse, MessageOut


def get_authorized_conversation(
    db: Session, owner_user_id: str, conversation_id: str
) -> Conversation:
    """Fetch a conversation belonging to `owner_user_id`, or raise 404."""
    conv = db.scalar(
        select(Conversation)
        .options(joinedload(Conversation.client))
        .where(
            Conversation.id == conversation_id,
            Conversation.owner_user_id == owner_user_id,
        )
    )
    if conv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )
    return conv


def create_or_open_conversation(
    db: Session, owner_user_id: str, client_id: str
) -> ConversationOut:
    """Return existing conversation for an owned client or create one."""
    client = db.scalar(
        select(Client).where(Client.id == client_id, Client.owner_user_id == owner_user_id)
    )
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Client not found.",
        )

    conv = db.scalar(
        select(Conversation)
        .options(joinedload(Conversation.client))
        .where(
            Conversation.owner_user_id == owner_user_id,
            Conversation.client_id == client_id,
        )
    )
    if conv is None:
        now = utc_now()
        conv = Conversation(
            owner_user_id=owner_user_id,
            client_id=client_id,
            status="archived" if client.archived_at else "active",
            created_at=now,
            updated_at=now,
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)
        conv.client = client

    return _build_conversation_out(db, conv, owner_user_id)


def list_conversations(
    db: Session,
    owner_user_id: str,
    q: Optional[str] = None,
    include_archived: bool = False,
) -> ConversationListResponse:
    """List conversations ordered by latest message timestamp (fallback updated_at)."""
    stmt = (
        select(Conversation)
        .join(Client, Conversation.client_id == Client.id)
        .options(joinedload(Conversation.client))
        .where(Conversation.owner_user_id == owner_user_id)
    )
    if not include_archived:
        stmt = stmt.where(Client.archived_at.is_(None), Conversation.status == "active")
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Client.name.ilike(pattern),
                Client.email.ilike(pattern),
                Client.phone.ilike(pattern),
                Client.company.ilike(pattern),
            )
        )

    stmt = stmt.order_by(
        Conversation.last_message_at.is_(None),
        Conversation.last_message_at.desc(),
        Conversation.updated_at.desc(),
    )
    convs = db.scalars(stmt).all()
    items = [_build_conversation_out(db, conv, owner_user_id) for conv in convs]
    return ConversationListResponse(items=items, total=len(items))


def get_messages(
    db: Session,
    owner_user_id: str,
    conversation_id: str,
    limit: int = 40,
    before_id: Optional[str] = None,
    after_id: Optional[str] = None,
) -> MessageListResponse:
    """Fetch paginated message history in chronological order."""
    get_authorized_conversation(db, owner_user_id, conversation_id)

    base_filter = [
        Message.conversation_id == conversation_id,
        Message.deleted_at.is_(None),
    ]

    if after_id:
        ref = db.scalar(
            select(Message).where(Message.id == after_id, Message.conversation_id == conversation_id)
        )
        if ref is not None:
            rows = db.scalars(
                select(Message)
                .where(
                    *base_filter,
                    or_(
                        Message.created_at > ref.created_at,
                        and_(Message.created_at == ref.created_at, Message.id > ref.id),
                    ),
                )
                .order_by(Message.created_at.asc(), Message.id.asc())
                .limit(limit)
            ).all()
            return MessageListResponse(
                items=[MessageOut.model_validate(m) for m in rows],
                has_more=False,
                next_before_id=None,
            )

    filters = list(base_filter)
    if before_id:
        ref = db.scalar(
            select(Message).where(Message.id == before_id, Message.conversation_id == conversation_id)
        )
        if ref is not None:
            filters.append(
                or_(
                    Message.created_at < ref.created_at,
                    and_(Message.created_at == ref.created_at, Message.id < ref.id),
                )
            )

    rows_desc = db.scalars(
        select(Message)
        .where(*filters)
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(limit + 1)
    ).all()

    has_more = len(rows_desc) > limit
    page_desc = rows_desc[:limit]
    page_asc = list(reversed(page_desc))
    next_before = page_asc[0].id if has_more and page_asc else None

    return MessageListResponse(
        items=[MessageOut.model_validate(m) for m in page_asc],
        has_more=has_more,
        next_before_id=next_before,
    )


def create_message(
    db: Session,
    owner_user_id: str,
    conversation_id: str,
    payload: MessageCreate,
    sender_role: str = "operator",
) -> tuple[MessageOut, bool]:
    """Persist a message with idempotency on (conversation_id, client_message_id).

    Returns (MessageOut, created_new).
    """
    settings = get_settings()
    if len(payload.body) > settings.MAX_MESSAGE_LENGTH:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Message exceeds maximum length of {settings.MAX_MESSAGE_LENGTH} characters.",
        )

    conv = get_authorized_conversation(db, owner_user_id, conversation_id)

    if payload.client_message_id:
        existing = db.scalar(
            select(Message).where(
                Message.conversation_id == conversation_id,
                Message.client_message_id == payload.client_message_id,
            )
        )
        if existing is not None:
            return MessageOut.model_validate(existing), False

    now = utc_now()
    msg = Message(
        conversation_id=conversation_id,
        sender_user_id=owner_user_id if sender_role == "operator" else None,
        sender_role=sender_role,
        client_message_id=payload.client_message_id,
        body=payload.body,
        message_type=payload.message_type,
        created_at=now,
    )
    conv.last_message_at = now
    conv.updated_at = now
    db.add(msg)
    db.add(conv)

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        if payload.client_message_id:
            existing = db.scalar(
                select(Message).where(
                    Message.conversation_id == conversation_id,
                    Message.client_message_id == payload.client_message_id,
                )
            )
            if existing is not None:
                return MessageOut.model_validate(existing), False
        raise

    if sender_role == "operator":
        _upsert_read_state(db, conversation_id, owner_user_id, msg.id, now)

    db.commit()
    db.refresh(msg)
    return MessageOut.model_validate(msg), True


def mark_conversation_read(
    db: Session,
    owner_user_id: str,
    conversation_id: str,
    last_read_message_id: Optional[str] = None,
) -> ReadStateOut:
    """Mark a conversation as read up to `last_read_message_id` or the latest message."""
    get_authorized_conversation(db, owner_user_id, conversation_id)

    target_message_id = last_read_message_id
    if target_message_id is not None:
        exists = db.scalar(
            select(Message.id).where(
                Message.id == target_message_id,
                Message.conversation_id == conversation_id,
            )
        )
        if exists is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Referenced message not found in this conversation.",
            )
    else:
        latest = db.scalar(
            select(Message.id)
            .where(Message.conversation_id == conversation_id, Message.deleted_at.is_(None))
            .order_by(Message.created_at.desc(), Message.id.desc())
            .limit(1)
        )
        target_message_id = latest

    now = utc_now()
    state = _upsert_read_state(db, conversation_id, owner_user_id, target_message_id, now)
    db.commit()
    db.refresh(state)
    return ReadStateOut.model_validate(state)


def _upsert_read_state(
    db: Session,
    conversation_id: str,
    user_id: str,
    last_read_message_id: Optional[str],
    now,
) -> ConversationReadState:
    state = db.scalar(
        select(ConversationReadState).where(
            ConversationReadState.conversation_id == conversation_id,
            ConversationReadState.user_id == user_id,
        )
    )
    if state is None:
        state = ConversationReadState(
            conversation_id=conversation_id,
            user_id=user_id,
            last_read_message_id=last_read_message_id,
            last_read_at=now,
        )
    else:
        if last_read_message_id is not None:
            state.last_read_message_id = last_read_message_id
        state.last_read_at = now
    db.add(state)
    return state


def compute_unread_count(db: Session, conversation_id: str, user_id: str) -> int:
    """Count non-deleted incoming messages after the user's last read message."""
    state = db.scalar(
        select(ConversationReadState).where(
            ConversationReadState.conversation_id == conversation_id,
            ConversationReadState.user_id == user_id,
        )
    )

    filters = [
        Message.conversation_id == conversation_id,
        Message.deleted_at.is_(None),
        Message.sender_role != "operator",
    ]

    if state is not None and state.last_read_message_id is not None:
        ref_msg = db.scalar(
            select(Message).where(
                Message.id == state.last_read_message_id,
                Message.conversation_id == conversation_id,
            )
        )
        if ref_msg is not None:
            filters.append(
                or_(
                    Message.created_at > ref_msg.created_at,
                    and_(Message.created_at == ref_msg.created_at, Message.id > ref_msg.id),
                )
            )
    elif state is not None:
        filters.append(Message.created_at > state.last_read_at)

    return db.scalar(select(func.count(Message.id)).where(*filters)) or 0


def _build_conversation_out(
    db: Session, conv: Conversation, owner_user_id: str
) -> ConversationOut:
    last_msg = db.scalar(
        select(Message)
        .where(Message.conversation_id == conv.id, Message.deleted_at.is_(None))
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(1)
    )
    unread = compute_unread_count(db, conv.id, owner_user_id)
    return ConversationOut(
        id=conv.id,
        owner_user_id=conv.owner_user_id,
        client_id=conv.client_id,
        status=conv.status,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        last_message_at=conv.last_message_at,
        client=ClientOut.model_validate(conv.client),
        last_message=MessageOut.model_validate(last_msg) if last_msg else None,
        unread_count=unread,
    )
