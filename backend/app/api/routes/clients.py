from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.client import ClientCreate, ClientListResponse, ClientOut, ClientUpdate
from app.services import client_service

router = APIRouter(prefix="/clients", tags=["clients"])


@router.get("", response_model=ClientListResponse)
def list_clients(
    q: Optional[str] = Query(default=None, max_length=120),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ClientListResponse:
    return client_service.list_clients(
        db,
        owner_user_id=current_user.id,
        q=q,
        include_archived=include_archived,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=ClientOut, status_code=status.HTTP_201_CREATED)
def create_client(
    payload: ClientCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ClientOut:
    client = client_service.create_client(db, current_user.id, payload)
    return ClientOut.model_validate(client)


@router.get("/{client_id}", response_model=ClientOut)
def get_client(
    client_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ClientOut:
    client = client_service.get_authorized_client(db, current_user.id, client_id)
    return ClientOut.model_validate(client)


@router.patch("/{client_id}", response_model=ClientOut)
def update_client(
    client_id: str,
    payload: ClientUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ClientOut:
    client = client_service.update_client(db, current_user.id, client_id, payload)
    return ClientOut.model_validate(client)


@router.delete("/{client_id}", response_model=ClientOut)
def archive_client(
    client_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ClientOut:
    client = client_service.archive_client(db, current_user.id, client_id)
    return ClientOut.model_validate(client)
