from fastapi.testclient import TestClient

from app.core.rate_limit import SlidingWindowRateLimiter
from tests.conftest import register_and_get_headers


def test_oversized_message_and_health_check(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    headers, _ = register_and_get_headers(client, email="sec@example.com")
    c = client.post("/api/clients", headers=headers, json={"name": "Sec Client"}).json()
    conv = client.post("/api/conversations", headers=headers, json={"client_id": c["id"]}).json()

    oversized = "a" * 4001
    resp = client.post(
        f"/api/conversations/{conv['id']}/messages",
        headers=headers,
        json={"body": oversized},
    )
    assert resp.status_code == 422


def test_sliding_window_rate_limiter() -> None:
    limiter = SlidingWindowRateLimiter()
    limiter.check("k", limit=2, window_seconds=60)
    limiter.check("k", limit=2, window_seconds=60)
    try:
        limiter.check("k", limit=2, window_seconds=60)
        assert False, "Expected HTTPException 429"
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 429
