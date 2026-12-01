from fastapi.testclient import TestClient

from tests.conftest import register_and_get_headers


def test_client_crud_search_archive_and_isolation(client: TestClient) -> None:
    headers_a, _ = register_and_get_headers(client, email="owner_a@example.com")
    headers_b, _ = register_and_get_headers(client, email="owner_b@example.com")

    # Create two clients for Owner A
    c1 = client.post(
        "/api/clients",
        headers=headers_a,
        json={
            "name": "Alice Cooper",
            "email": "alice@studio.example.com",
            "phone": "+1 555 1111",
            "company": "Northstar",
            "notes": "VIP account",
        },
    )
    assert c1.status_code == 201, c1.text
    alice_id = c1.json()["id"]

    c2 = client.post(
        "/api/clients",
        headers=headers_a,
        json={
            "name": "Bob Builder",
            "email": "bob@construct.example.com",
            "phone": "+1 555 2222",
        },
    )
    assert c2.status_code == 201, c2.text
    bob_id = c2.json()["id"]

    # Search by name, email, phone
    assert client.get("/api/clients?q=Alice", headers=headers_a).json()["total"] == 1
    assert client.get("/api/clients?q=construct.example.com", headers=headers_a).json()["total"] == 1
    assert client.get("/api/clients?q=1111", headers=headers_a).json()["total"] == 1

    # Update client
    upd = client.patch(
        f"/api/clients/{alice_id}",
        headers=headers_a,
        json={"company": "Northstar Creative"},
    )
    assert upd.status_code == 200
    assert upd.json()["company"] == "Northstar Creative"

    # Cross-user authorization check: Owner B cannot read, edit, or archive Owner A's client
    assert client.get(f"/api/clients/{alice_id}", headers=headers_b).status_code == 404
    assert (
        client.patch(f"/api/clients/{alice_id}", headers=headers_b, json={"name": "Hacked"}).status_code
        == 404
    )
    assert client.delete(f"/api/clients/{alice_id}", headers=headers_b).status_code == 404
    assert client.get("/api/clients", headers=headers_b).json()["total"] == 0

    # Archive Bob
    arch = client.delete(f"/api/clients/{bob_id}", headers=headers_a)
    assert arch.status_code == 200
    assert arch.json()["archived_at"] is not None

    # Active list excludes Bob; include_archived=true shows both
    active_list = client.get("/api/clients", headers=headers_a).json()
    assert active_list["total"] == 1
    assert active_list["items"][0]["id"] == alice_id

    all_list = client.get("/api/clients?include_archived=true", headers=headers_a).json()
    assert all_list["total"] == 2

    # Unarchive Bob
    unarch = client.patch(f"/api/clients/{bob_id}", headers=headers_a, json={"archived": False})
    assert unarch.status_code == 200
    assert unarch.json()["archived_at"] is None
