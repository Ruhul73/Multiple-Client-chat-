import json
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect
import jwt
from pydantic import ValidationError
from sqlalchemy import select

from app.core.config import get_settings
from app.core.logging_config import get_logger
from app.core.rate_limit import rate_limiter
from app.core.security import decode_access_token, utc_now
from app.db.session import SessionLocal
from app.models.user import User
from app.schemas.message import MessageCreate
from app.services import conversation_service
from app.websocket.manager import connection_manager

logger = get_logger("chathub.ws.router")

router = APIRouter(tags=["websocket"])


def _authenticate_ws_token(token: Optional[str]) -> Optional[str]:
    if not token:
        return None
    try:
        payload = decode_access_token(token)
    except jwt.InvalidTokenError:
        return None
    user_id = payload.get("sub")
    if not user_id:
        return None
    with SessionLocal() as db:
        user = db.scalar(select(User.id).where(User.id == user_id))
        return user


@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: Optional[str] = Query(default=None),
) -> None:
    user_id = _authenticate_ws_token(token)
    if not user_id:
        await websocket.close(code=4401)
        return

    await websocket.accept()
    await connection_manager.connect(user_id, websocket)

    await connection_manager.send_personal(
        websocket,
        {
            "type": "connection:ready",
            "user_id": user_id,
            "server_time": utc_now().isoformat(),
        },
    )

    try:
        while True:
            raw_text = await websocket.receive_text()
            if len(raw_text) > 16384:
                await connection_manager.send_personal(
                    websocket,
                    {
                        "type": "message:error",
                        "client_message_id": None,
                        "code": "payload_too_large",
                        "detail": "Payload exceeds maximum allowed size.",
                    },
                )
                continue

            try:
                data = json.loads(raw_text)
            except json.JSONDecodeError:
                await connection_manager.send_personal(
                    websocket,
                    {
                        "type": "message:error",
                        "client_message_id": None,
                        "code": "invalid_json",
                        "detail": "Malformed JSON payload.",
                    },
                )
                continue

            if not isinstance(data, dict):
                await connection_manager.send_personal(
                    websocket,
                    {
                        "type": "message:error",
                        "client_message_id": None,
                        "code": "invalid_payload",
                        "detail": "Payload must be a JSON object.",
                    },
                )
                continue

            event_type = data.get("type")

            if event_type == "ping":
                await connection_manager.send_personal(
                    websocket, {"type": "pong", "server_time": utc_now().isoformat()}
                )
                continue

            if event_type == "message:send":
                await _handle_message_send(websocket, user_id, data)
                continue

            if event_type == "conversation:read":
                await _handle_conversation_read(websocket, user_id, data)
                continue

            await connection_manager.send_personal(
                websocket,
                {
                    "type": "message:error",
                    "client_message_id": data.get("client_message_id"),
                    "code": "unsupported_event",
                    "detail": "Unsupported WebSocket event type.",
                },
            )
    except WebSocketDisconnect:
        await connection_manager.disconnect(user_id, websocket)
    except Exception:
        logger.exception("Unexpected WebSocket error for user_id=%s", user_id)
        await connection_manager.disconnect(user_id, websocket)


async def _handle_message_send(websocket: WebSocket, user_id: str, data: dict) -> None:
    client_message_id = data.get("client_message_id")
    conversation_id = data.get("conversation_id")

    if not isinstance(conversation_id, str) or not conversation_id.strip():
        await connection_manager.send_personal(
            websocket,
            {
                "type": "message:error",
                "client_message_id": client_message_id,
                "code": "validation_error",
                "detail": "conversation_id is required.",
            },
        )
        return

    settings = get_settings()
    try:
        rate_limiter.check(
            f"msg:send:{user_id}",
            limit=settings.MESSAGE_RATE_LIMIT_PER_MINUTE,
        )
    except HTTPException as exc:
        await connection_manager.send_personal(
            websocket,
            {
                "type": "message:error",
                "client_message_id": client_message_id,
                "code": "rate_limited",
                "detail": exc.detail,
            },
        )
        return

    try:
        payload = MessageCreate(
            body=data.get("body", ""),
            client_message_id=client_message_id,
            message_type=data.get("message_type", "text"),
        )
    except (ValidationError, TypeError):
        await connection_manager.send_personal(
            websocket,
            {
                "type": "message:error",
                "client_message_id": client_message_id,
                "code": "validation_error",
                "detail": "Invalid or empty message payload.",
            },
        )
        return

    try:
        with SessionLocal() as db:
            msg_out, created = conversation_service.create_message(
                db,
                owner_user_id=user_id,
                conversation_id=conversation_id,
                payload=payload,
                sender_role="operator",
            )
    except HTTPException as exc:
        await connection_manager.send_personal(
            websocket,
            {
                "type": "message:error",
                "client_message_id": client_message_id,
                "code": "authorization_or_validation_error",
                "detail": exc.detail,
            },
        )
        return
    except Exception:
        logger.exception("Database error persisting message for user_id=%s", user_id)
        await connection_manager.send_personal(
            websocket,
            {
                "type": "message:error",
                "client_message_id": client_message_id,
                "code": "persistence_error",
                "detail": "Failed to save message.",
            },
        )
        return

    serialized = msg_out.model_dump(mode="json")
    await connection_manager.send_personal(
        websocket,
        {
            "type": "message:ack",
            "client_message_id": client_message_id,
            "message": serialized,
        },
    )
    if created:
        await connection_manager.broadcast_to_user(
            user_id,
            {"type": "message:new", "message": serialized},
            exclude=websocket,
        )


async def _handle_conversation_read(websocket: WebSocket, user_id: str, data: dict) -> None:
    conversation_id = data.get("conversation_id")
    last_read_message_id = data.get("last_read_message_id")
    if not isinstance(conversation_id, str) or not conversation_id.strip():
        await connection_manager.send_personal(
            websocket,
            {
                "type": "message:error",
                "client_message_id": None,
                "code": "validation_error",
                "detail": "conversation_id is required.",
            },
        )
        return

    try:
        with SessionLocal() as db:
            state = conversation_service.mark_conversation_read(
                db,
                owner_user_id=user_id,
                conversation_id=conversation_id,
                last_read_message_id=last_read_message_id,
            )
    except HTTPException as exc:
        await connection_manager.send_personal(
            websocket,
            {
                "type": "message:error",
                "client_message_id": None,
                "code": "read_state_error",
                "detail": exc.detail,
            },
        )
        return

    await connection_manager.broadcast_to_user(
        user_id,
        {
            "type": "conversation:read",
            "conversation_id": conversation_id,
            "last_read_message_id": state.last_read_message_id,
            "last_read_at": state.last_read_at.isoformat(),
        },
    )
