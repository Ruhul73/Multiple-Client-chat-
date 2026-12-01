from collections import defaultdict
import asyncio
from typing import Dict, Set

from fastapi import WebSocket

from app.core.logging_config import get_logger

logger = get_logger("chathub.ws")


class ConnectionManager:
    """Manages active authenticated WebSocket connections keyed by user_id."""

    def __init__(self) -> None:
        self._connections: Dict[str, Set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        async with self._lock:
            self._connections[user_id].add(websocket)
        logger.info("WebSocket connected user_id=%s active_tabs=%d", user_id, len(self._connections[user_id]))

    async def disconnect(self, user_id: str, websocket: WebSocket) -> None:
        async with self._lock:
            sockets = self._connections.get(user_id)
            if sockets:
                sockets.discard(websocket)
                if not sockets:
                    self._connections.pop(user_id, None)
        logger.info("WebSocket disconnected user_id=%s", user_id)

    async def send_personal(self, websocket: WebSocket, payload: dict) -> None:
        try:
            await websocket.send_json(payload)
        except Exception:
            logger.warning("Failed sending WebSocket frame to client")

    async def broadcast_to_user(
        self,
        user_id: str,
        payload: dict,
        exclude: WebSocket | None = None,
    ) -> None:
        async with self._lock:
            targets = list(self._connections.get(user_id, set()))

        stale: list[WebSocket] = []
        for ws in targets:
            if exclude is not None and ws is exclude:
                continue
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)

        if stale:
            async with self._lock:
                sockets = self._connections.get(user_id)
                if sockets:
                    for ws in stale:
                        sockets.discard(ws)
                    if not sockets:
                        self._connections.pop(user_id, None)


connection_manager = ConnectionManager()
