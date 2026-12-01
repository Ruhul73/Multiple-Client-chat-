from typing import List, Optional

from pydantic import BaseModel


class ClientActivityItem(BaseModel):
    client_id: str
    client_name: str
    company: Optional[str] = None
    is_sample: bool = False
    message_count: int
    unread_count: int


class AnalyticsSummaryOut(BaseModel):
    total_clients: int
    active_clients: int
    archived_clients: int
    total_conversations: int
    total_messages: int
    operator_messages: int
    client_messages: int
    total_unread_messages: int
    top_clients: List[ClientActivityItem]
