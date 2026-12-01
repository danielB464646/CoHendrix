"""FastAPI application entry point: `uvicorn cohendrix.main:app`."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from cohendrix import __version__
from cohendrix.api.auth import ACCESS_KEY_HEADER
from cohendrix.api.health import router as health_router
from cohendrix.api.sketches import router as sketches_router
from cohendrix.config import get_settings


def create_app() -> FastAPI:
    app = FastAPI(title="Co-Hendrix", version=__version__)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=get_settings().cors_origin_list,
        allow_methods=["GET", "POST"],
        allow_headers=[ACCESS_KEY_HEADER],
    )
    app.include_router(health_router)
    app.include_router(sketches_router)
    return app


app = create_app()
