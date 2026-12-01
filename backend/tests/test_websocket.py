from fastapi.testclient import TestClient
import pytest
from starlette.websockets import WebSocketDisconnect

from tests.conftest import register_and_get_headers


def test_websocket_rejects_unauthenticated_connection(client: TestClient) -> None:
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/ws"):
            pass

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/ws?token=invalid.jwt.token"):
            pass


def test_websocket_realtime_two_sessions_ack_idempotency_and_errors(client: TestClient) -> None:
    headers_a, auth_a = register_and_get_headers(client, email="ws_a@example.com")
    headers_b, _ = register_and_get_headers(client, email="ws_b@example.com")
    token_a = auth_a["access_token"]

    c_a = client.post("/api/clients", headers=headers_a, json={"name": "WS Client"}).json()
    conv_a = client.post("/api/conversations", headers=headers_a, json={"client_id": c_a["id"]}).json()

    c_b = client.post("/api/clients", headers=headers_b, json={"name": "Other User Client"}).json()
    conv_b = client.post("/api/conversations", headers=headers_b, json={"client_id": c_b["id"]}).json()

    with client.websocket_connect(f"/api/ws?token={token_a}") as ws1, client.websocket_connect(
        f"/api/ws?token={token_a}"
    ) as ws2:
        ready1 = ws1.receive_json()
        ready2 = ws2.receive_json()
        assert ready1["type"] == "connection:ready"
        assert ready2["type"] == "connection:ready"

        # Session 1 sends a message
        ws1.send_json(
            {
                "type": "message:send",
                "conversation_id": conv_a["id"],
                "client_message_id": "ws-msg-1",
                "body": "Hello across sessions!",
            }
        )

        ack = ws1.receive_json()
        assert ack["type"] == "message:ack"
        assert ack["client_message_id"] == "ws-msg-1"
        assert ack["message"]["body"] == "Hello across sessions!"
        saved_id = ack["message"]["id"]

        # Session 2 receives message:new in real time
        new_evt = ws2.receive_json()
        assert new_evt["type"] == "message:new"
        assert new_evt["message"]["id"] == saved_id
        assert new_evt["message"]["body"] == "Hello across sessions!"

        # Resending same client_message_id (reconnect retry) returns same message ID without broadcasting duplicate
        ws1.send_json(
            {
                "type": "message:send",
                "conversation_id": conv_a["id"],
                "client_message_id": "ws-msg-1",
                "body": "Hello across sessions!",
            }
        )
        ack_retry = ws1.receive_json()
        assert ack_retry["type"] == "message:ack"
        assert ack_retry["message"]["id"] == saved_id

        # Empty body produces safe message:error
        ws1.send_json(
            {
                "type": "message:send",
                "conversation_id": conv_a["id"],
                "client_message_id": "ws-empty",
                "body": "   ",
            }
        )
        err_empty = ws1.receive_json()
        assert err_empty["type"] == "message:error"
        assert err_empty["code"] == "validation_error"

        # Trying to send to another user's conversation produces authorization error
        ws1.send_json(
            {
                "type": "message:send",
                "conversation_id": conv_b["id"],
                "client_message_id": "ws-unauth",
                "body": "Cross-tenant attempt",
            }
        )
        err_unauth = ws1.receive_json()
        assert err_unauth["type"] == "message:error"

    # Message persisted in database after refresh
    history = client.get(f"/api/conversations/{conv_a['id']}/messages", headers=headers_a).json()
    assert len(history["items"]) == 1
    assert history["items"][0]["id"] == saved_id
