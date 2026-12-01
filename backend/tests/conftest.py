import os
from pathlib import Path
import tempfile

# Configure isolated test environment BEFORE importing app modules
_TEST_DIR = tempfile.mkdtemp(prefix="chathub_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_TEST_DIR) / 'test.db'}"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-for-automated-tests-only-1234"
os.environ["SEED_SAMPLE_DATA"] = "false"
os.environ["AUTH_RATE_LIMIT_PER_MINUTE"] = "200"
os.environ["MESSAGE_RATE_LIMIT_PER_MINUTE"] = "500"

from fastapi.testclient import TestClient
import pytest

from app.core.rate_limit import rate_limiter
from app.db.base import Base
from app.db.session import engine
from app.main import create_app


@pytest.fixture(autouse=True)
def reset_database():
    """Recreate all tables and reset rate limiter between tests."""
    rate_limiter.reset()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client() -> TestClient:
    app = create_app()
    with TestClient(app) as tc:
        yield tc


def register_and_get_headers(
    tc: TestClient,
    email: str = "operator@example.com",
    password: str = "StrongPass!123",
    display_name: str = "Operator One",
) -> tuple[dict[str, str], dict]:
    resp = tc.post(
        "/api/auth/register",
        json={"display_name": display_name, "email": email, "password": password},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data
