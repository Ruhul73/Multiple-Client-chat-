from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.schemas.message import MessageCreate
from app.services import conversation_service
from tests.conftest import register_and_get_headers


def test_conversations_pagination_ordering_unread_and_isolation(client: TestClient) -> None:
    headers_a, auth_a = register_and_get_headers(client, email="chat_a@example.com")
    headers_b, _ = register_and_get_headers(client, email="chat_b@example.com")
    user_a_id = auth_a["user"]["id"]

    c1 = client.post("/api/clients", headers=headers_a, json={"name": "Client One"}).json()
    c2 = client.post("/api/clients", headers=headers_a, json={"name": "Client Two"}).json()

    conv1 = client.post("/api/conversations", headers=headers_a, json={"client_id": c1["id"]}).json()
    conv2 = client.post("/api/conversations", headers=headers_a, json={"client_id": c2["id"]}).json()

    # Send 5 messages in conv1 via REST (with idempotency check)
    for i in range(5):
        resp = client.post(
            f"/api/conversations/{conv1['id']}/messages",
            headers=headers_a,
            json={"body": f"Message {i}", "client_message_id": f"cid-{i}"},
        )
        assert resp.status_code == 201

    # Duplicate client_message_id should not create a duplicate message
    dup = client.post(
        f"/api/conversations/{conv1['id']}/messages",
        headers=headers_a,
        json={"body": "Message 0", "client_message_id": "cid-0"},
    )
    assert dup.status_code == 201

    # Pagination: limit=3 returns last 3 messages chronologically + has_more=True
    page1 = client.get(f"/api/conversations/{conv1['id']}/messages?limit=3", headers=headers_a).json()
    assert [m["body"] for m in page1["items"]] == ["Message 2", "Message 3", "Message 4"]
    assert page1["has_more"] is True
    assert page1["next_before_id"] == page1["items"][0]["id"]

    page2 = client.get(
        f"/api/conversations/{conv1['id']}/messages?limit=3&before_id={page1['next_before_id']}",
        headers=headers_a,
    ).json()
    assert [m["body"] for m in page2["items"]] == ["Message 0", "Message 1"]
    assert page2["has_more"] is False

    # Simulate an incoming client message in conv2 -> conv2 moves to top and has unread_count=1
    with SessionLocal() as db:
        conversation_service.create_message(
            db,
            owner_user_id=user_a_id,
            conversation_id=conv2["id"],
            payload=MessageCreate(body="Incoming client inquiry"),
            sender_role="client",
        )

    convs = client.get("/api/conversations", headers=headers_a).json()["items"]
    assert convs[0]["id"] == conv2["id"]
    assert convs[0]["unread_count"] == 1
    assert convs[0]["last_message"]["body"] == "Incoming client inquiry"

    # Mark conv2 as read -> unread_count becomes 0
    read_resp = client.patch(f"/api/conversations/{conv2['id']}/read", headers=headers_a)
    assert read_resp.status_code == 200
    convs_after_read = client.get("/api/conversations", headers=headers_a).json()["items"]
    assert convs_after_read[0]["unread_count"] == 0

    # Analytics reflects persisted data
    analytics = client.get("/api/analytics", headers=headers_a).json()
    assert analytics["total_clients"] == 2
    assert analytics["total_messages"] == 6
    assert analytics["operator_messages"] == 5
    assert analytics["client_messages"] == 1

    # Owner B cannot access Owner A's conversations or messages
    assert client.get(f"/api/conversations/{conv1['id']}/messages", headers=headers_b).status_code == 404
    assert (
        client.post(
            f"/api/conversations/{conv1['id']}/messages",
            headers=headers_b,
            json={"body": "Unauthorized"},
        ).status_code
        == 404
    )
    assert client.patch(f"/api/conversations/{conv1['id']}/read", headers=headers_b).status_code == 404
