from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models.client import Client
from app.models.conversation import Conversation
from app.schemas.client import ClientCreate, ClientListResponse, ClientOut, ClientUpdate


def list_clients(
    db: Session,
    owner_user_id: str,
    q: Optional[str] = None,
    include_archived: bool = False,
    limit: int = 50,
    offset: int = 0,
) -> ClientListResponse:
    """List authorized clients with optional search on name, email, phone, or company."""
    filters = [Client.owner_user_id == owner_user_id]
    if not include_archived:
        filters.append(Client.archived_at.is_(None))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        filters.append(
            or_(
                Client.name.ilike(pattern),
                Client.email.ilike(pattern),
                Client.phone.ilike(pattern),
                Client.company.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count(Client.id)).where(*filters)) or 0
    rows = db.scalars(
        select(Client)
        .where(*filters)
        .order_by(Client.archived_at.is_not(None), Client.updated_at.desc(), Client.name.asc())
        .offset(offset)
        .limit(limit)
    ).all()

    return ClientListResponse(
        items=[ClientOut.model_validate(row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def get_authorized_client(db: Session, owner_user_id: str, client_id: str) -> Client:
    """Fetch a client owned by the authenticated user, or raise 404."""
    client = db.scalar(
        select(Client).where(Client.id == client_id, Client.owner_user_id == owner_user_id)
    )
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Client not found.",
        )
    return client


def create_client(db: Session, owner_user_id: str, payload: ClientCreate) -> Client:
    """Create a new client and initialize its conversation thread."""
    now = utc_now()
    client = Client(
        owner_user_id=owner_user_id,
        name=payload.name,
        email=payload.email,
        phone=payload.phone,
        company=payload.company,
        notes=payload.notes,
        is_sample=False,
        created_at=now,
        updated_at=now,
    )
    db.add(client)
    db.flush()

    conversation = Conversation(
        owner_user_id=owner_user_id,
        client_id=client.id,
        status="active",
        created_at=now,
        updated_at=now,
    )
    db.add(conversation)
    db.commit()
    db.refresh(client)
    return client


def update_client(
    db: Session,
    owner_user_id: str,
    client_id: str,
    payload: ClientUpdate,
) -> Client:
    """Update editable fields or archive state for an authorized client."""
    client = get_authorized_client(db, owner_user_id, client_id)
    data = payload.model_dump(exclude_unset=True)

    archived_flag = data.pop("archived", None)
    for field, value in data.items():
        setattr(client, field, value)

    now = utc_now()
    if archived_flag is True and client.archived_at is None:
        client.archived_at = now
        _sync_conversation_status(db, owner_user_id, client.id, "archived", now)
    elif archived_flag is False and client.archived_at is not None:
        client.archived_at = None
        _sync_conversation_status(db, owner_user_id, client.id, "active", now)

    client.updated_at = now
    db.add(client)
    db.commit()
    db.refresh(client)
    return client


def archive_client(db: Session, owner_user_id: str, client_id: str) -> Client:
    """Archive an authorized client (soft archive preserving conversation history)."""
    client = get_authorized_client(db, owner_user_id, client_id)
    now = utc_now()
    if client.archived_at is None:
        client.archived_at = now
        client.updated_at = now
        _sync_conversation_status(db, owner_user_id, client.id, "archived", now)
        db.add(client)
        db.commit()
        db.refresh(client)
    return client


def _sync_conversation_status(
    db: Session,
    owner_user_id: str,
    client_id: str,
    new_status: str,
    now,
) -> None:
    convs = db.scalars(
        select(Conversation).where(
            Conversation.owner_user_id == owner_user_id,
            Conversation.client_id == client_id,
        )
    ).all()
    for conv in convs:
        conv.status = new_status
        conv.updated_at = now
        db.add(conv)
