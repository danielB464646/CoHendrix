"""FastAPI application entry point: `uvicorn cohendrix.main:app`."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from cohendrix import __version__
from cohendrix.api.auth import ACCESS_KEY_HEADER
from cohendrix.api.edits import router as edits_router
from cohendrix.api.exports import router as exports_router
from cohendrix.api.health import router as health_router
from cohendrix.api.keys import router as keys_router
from cohendrix.api.models import router as models_router
from cohendrix.api.runs import router as runs_router
from cohendrix.api.runs import run_store
from cohendrix.api.sketches import IMPORT_NOTICE_HEADER
from cohendrix.api.sketches import router as sketches_router
from cohendrix.config import get_settings
from cohendrix.llm import warm_up
from cohendrix.run_store import RunStoreError

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    warm_up(settings)
    if store := run_store(settings):
        try:
            store.prepare()
        except RunStoreError:
            logger.warning("The database is not available yet; edit requests will be refused.")
    else:
        logger.warning("RECORD_RUNS is off: edit requests are not recorded (FR18).")
    yield


def database_unavailable(_: Request, error: Exception) -> JSONResponse:
    return JSONResponse({"detail": str(error)}, status.HTTP_503_SERVICE_UNAVAILABLE)


def create_app() -> FastAPI:
    settings = get_settings()
    if not settings.access_key.get_secret_value():
        logger.warning(
            "ACCESS_KEY is not set, so uploads will be refused. "
            "Add ACCESS_KEY=dev-key-change-me to .env (see README, 'Run the project')."
        )
    app = FastAPI(title="Co-Hendrix", version=__version__, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST"],
        allow_headers=[ACCESS_KEY_HEADER],
        expose_headers=[IMPORT_NOTICE_HEADER],
    )
    app.add_exception_handler(RunStoreError, database_unavailable)
    app.include_router(health_router)
    app.include_router(sketches_router)
    app.include_router(edits_router)
    app.include_router(models_router)
    app.include_router(runs_router)
    app.include_router(keys_router)
    app.include_router(exports_router)
    return app


app = create_app()
