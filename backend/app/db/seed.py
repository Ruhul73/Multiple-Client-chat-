from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.core.security import hash_password, utc_now
from app.models.client import Client
from app.models.conversation import Conversation
from app.models.message import Message
from app.models.read_state import ConversationReadState
from app.models.user import User

logger = get_logger("chathub.seed")

DEMO_EMAIL = "demo@chathub.app"
DEMO_PASSWORD = "DemoUser!2026"


def seed_sample_data(db: Session) -> None:
    """Seed clearly labeled development sample data if the database has no users."""
    existing_users = db.scalar(select(func.count(User.id))) or 0
    if existing_users > 0:
        return

    now = utc_now()
    demo_user = User(
        display_name="Alex Operator (Demo)",
        email=DEMO_EMAIL,
        password_hash=hash_password(DEMO_PASSWORD),
        created_at=now - timedelta(days=5),
        updated_at=now - timedelta(days=5),
    )
    db.add(demo_user)
    db.flush()

    sample_clients_spec = [
        {
            "name": "Alice Cooper",
            "email": "alice.cooper@example.com",
            "phone": "+1 555-0142",
            "company": "Northstar Studio (Sample)",
            "notes": "Sample client record for local development and UI verification.",
            "messages": [
                ("client", "Hello! 👋", timedelta(minutes=38)),
                ("operator", "Hi Alice! How are you?", timedelta(minutes=36)),
                ("client", "Great! This multi-client workspace is working smoothly.", timedelta(minutes=34)),
                ("operator", "That's awesome! Let me know if you need any updates on your project.", timedelta(minutes=30)),
            ],
            "unread_tail": 0,
        },
        {
            "name": "John Doe",
            "email": "john.doe@example.com",
            "phone": "+1 555-0198",
            "company": "Summit Logistics (Sample)",
            "notes": "Sample client record with unread messages for testing badges.",
            "messages": [
                ("client", "Hi team, checking in on our Q4 onboarding timeline.", timedelta(minutes=24)),
                ("operator", "Welcome aboard, John! Sending over the onboarding checklist today.", timedelta(minutes=20)),
                ("client", "Thanks! Can we schedule a quick review tomorrow morning?", timedelta(minutes=6)),
                ("client", "Also please add Sarah from our ops team to the notes.", timedelta(minutes=4)),
            ],
            "unread_tail": 2,
        },
        {
            "name": "Sarah Khan",
            "email": "sarah.khan@example.com",
            "phone": "+1 555-0174",
            "company": "Crescent Retail (Sample)",
            "notes": "Sample client record demonstrating ordered conversation previews.",
            "messages": [
                ("operator", "Hello Sarah, your client workspace is ready.", timedelta(hours=2)),
                ("client", "Perfect, thank you! Looking forward to collaborating here.", timedelta(minutes=12)),
            ],
            "unread_tail": 1,
        },
    ]

    for spec in sample_clients_spec:
        client = Client(
            owner_user_id=demo_user.id,
            name=spec["name"],
            email=spec["email"],
            phone=spec["phone"],
            company=spec["company"],
            notes=spec["notes"],
            is_sample=True,
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(days=1),
        )
        db.add(client)
        db.flush()

        conv = Conversation(
            owner_user_id=demo_user.id,
            client_id=client.id,
            status="active",
            created_at=now - timedelta(days=2),
            updated_at=now,
        )
        db.add(conv)
        db.flush()

        created_messages: list[Message] = []
        for role, body, delta in spec["messages"]:
            msg_time = now - delta
            msg = Message(
                conversation_id=conv.id,
                sender_user_id=demo_user.id if role == "operator" else None,
                sender_role=role,
                body=body,
                message_type="text",
                created_at=msg_time,
            )
            db.add(msg)
            created_messages.append(msg)
            conv.last_message_at = msg_time
            conv.updated_at = msg_time

        db.flush()

        unread_tail = spec["unread_tail"]
        if unread_tail == 0 and created_messages:
            last_read = created_messages[-1]
            db.add(
                ConversationReadState(
                    conversation_id=conv.id,
                    user_id=demo_user.id,
                    last_read_message_id=last_read.id,
                    last_read_at=last_read.created_at,
                )
            )
        elif unread_tail > 0 and len(created_messages) > unread_tail:
            last_read = created_messages[-unread_tail - 1]
            db.add(
                ConversationReadState(
                    conversation_id=conv.id,
                    user_id=demo_user.id,
                    last_read_message_id=last_read.id,
                    last_read_at=last_read.created_at,
                )
            )

    db.commit()
    logger.info("Seeded development sample user and sample client conversations.")
