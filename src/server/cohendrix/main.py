"""FastAPI application entry point: `uvicorn cohendrix.main:app`."""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from cohendrix import __version__
from cohendrix.api.auth import ACCESS_KEY_HEADER
from cohendrix.api.health import router as health_router
from cohendrix.api.sketches import router as sketches_router
from cohendrix.config import get_settings

logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    settings = get_settings()
    if not settings.access_key.get_secret_value():
        logger.warning(
            "ACCESS_KEY is not set, so uploads will be refused. "
            "Add ACCESS_KEY=dev-key-change-me to .env (see README, 'Run the server')."
        )
    app = FastAPI(title="Co-Hendrix", version=__version__)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST"],
        allow_headers=[ACCESS_KEY_HEADER],
    )
    app.include_router(health_router)
    app.include_router(sketches_router)
    return app


app = create_app()
