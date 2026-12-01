from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.user import User


def test_register_login_me_logout_flow(client: TestClient) -> None:
    # Register
    reg = client.post(
        "/api/auth/register",
        json={
            "display_name": "Zara Operator",
            "email": "Zara@Example.com",
            "password": "Password!123",
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["user"]["email"] == "zara@example.com"
    assert "password_hash" not in reg_data["user"]
    token = reg_data["access_token"]

    # Verify password is hashed (not plaintext) in DB
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "zara@example.com"))
        assert user is not None
        assert user.password_hash != "Password!123"
        assert user.password_hash.startswith("$argon2")

    # Duplicate email returns 409
    dup = client.post(
        "/api/auth/register",
        json={
            "display_name": "Duplicate",
            "email": "zara@example.com",
            "password": "Password!123",
        },
    )
    assert dup.status_code == 409

    # Protected /me works with valid token
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["display_name"] == "Zara Operator"

    # Update profile display name
    upd = client.patch(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
        json={"display_name": "Zara Lead"},
    )
    assert upd.status_code == 200
    assert upd.json()["display_name"] == "Zara Lead"

    # Logout revokes current token
    out = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    assert out.status_code == 200

    me_after_logout = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_after_logout.status_code == 401

    # Login with wrong password fails
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "zara@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Login with right password succeeds
    good_login = client.post(
        "/api/auth/login",
        json={"email": "zara@example.com", "password": "Password!123"},
    )
    assert good_login.status_code == 200
    assert good_login.json()["user"]["display_name"] == "Zara Lead"


def test_private_routes_reject_unauthenticated_requests(client: TestClient) -> None:
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/clients").status_code == 401
    assert client.get("/api/conversations").status_code == 401
    assert client.get("/api/analytics").status_code == 401


def test_seed_sample_data_allows_demo_login(client: TestClient) -> None:
    from app.db.seed import DEMO_EMAIL, DEMO_PASSWORD, seed_sample_data

    with SessionLocal() as db:
        seed_sample_data(db)

    resp = client.post(
        "/api/auth/login",
        json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD},
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    convs = client.get("/api/conversations", headers={"Authorization": f"Bearer {token}"})
    assert convs.status_code == 200
    assert convs.json()["total"] == 3
    assert all(item["client"]["is_sample"] is True for item in convs.json()["items"])
