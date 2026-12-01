from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.client import Client
from app.models.conversation import Conversation
from app.models.message import Message
from app.schemas.analytics import AnalyticsSummaryOut, ClientActivityItem
from app.services.conversation_service import compute_unread_count


def get_analytics_summary(db: Session, owner_user_id: str) -> AnalyticsSummaryOut:
    """Compute real database metrics for the authenticated operator's workspace."""
    total_clients = db.scalar(
        select(func.count(Client.id)).where(Client.owner_user_id == owner_user_id)
    ) or 0
    archived_clients = db.scalar(
        select(func.count(Client.id)).where(
            Client.owner_user_id == owner_user_id, Client.archived_at.is_not(None)
        )
    ) or 0
    active_clients = total_clients - archived_clients

    conversations = db.scalars(
        select(Conversation)
        .options(joinedload(Conversation.client))
        .where(Conversation.owner_user_id == owner_user_id)
    ).all()

    total_messages = db.scalar(
        select(func.count(Message.id))
        .join(Conversation, Message.conversation_id == Conversation.id)
        .where(Conversation.owner_user_id == owner_user_id, Message.deleted_at.is_(None))
    ) or 0

    operator_messages = db.scalar(
        select(func.count(Message.id))
        .join(Conversation, Message.conversation_id == Conversation.id)
        .where(
            Conversation.owner_user_id == owner_user_id,
            Message.deleted_at.is_(None),
            Message.sender_role == "operator",
        )
    ) or 0

    client_messages = total_messages - operator_messages

    top_clients: list[ClientActivityItem] = []
    total_unread = 0
    for conv in conversations:
        msg_count = db.scalar(
            select(func.count(Message.id)).where(
                Message.conversation_id == conv.id, Message.deleted_at.is_(None)
            )
        ) or 0
        unread = compute_unread_count(db, conv.id, owner_user_id)
        total_unread += unread
        top_clients.append(
            ClientActivityItem(
                client_id=conv.client.id,
                client_name=conv.client.name,
                company=conv.client.company,
                is_sample=conv.client.is_sample,
                message_count=msg_count,
                unread_count=unread,
            )
        )

    top_clients.sort(key=lambda c: c.message_count, reverse=True)

    return AnalyticsSummaryOut(
        total_clients=total_clients,
        active_clients=active_clients,
        archived_clients=archived_clients,
        total_conversations=len(conversations),
        total_messages=total_messages,
        operator_messages=operator_messages,
        client_messages=client_messages,
        total_unread_messages=total_unread,
        top_clients=top_clients[:10],
    )
