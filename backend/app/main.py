from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import analytics, auth, clients, conversations, health
from app.core.config import get_settings
from app.core.logging_config import configure_logging
from app.db.base import Base
from app.db.seed import seed_sample_data
from app.db.session import SessionLocal, engine
from app.websocket import router as ws_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    configure_logging(debug=settings.DEBUG)
    # Ensure schema exists for local development/tests when migrations haven't been run manually
    Base.metadata.create_all(bind=engine)
    if settings.SEED_SAMPLE_DATA:
        with SessionLocal() as db:
            seed_sample_data(db)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    app.include_router(health.router, prefix="/api")
    app.include_router(auth.router, prefix="/api")
    app.include_router(clients.router, prefix="/api")
    app.include_router(conversations.router, prefix="/api")
    app.include_router(analytics.router, prefix="/api")
    app.include_router(ws_router.router, prefix="/api")

    return app


app = create_app()
