"""Edit requests: a sketch, a region and a request in, a verified patch or an abstain out."""

import asyncio
import threading
from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.concurrency import run_in_threadpool

from cohendrix.api.auth import require_access_key
from cohendrix.api.runs import run_store
from cohendrix.config import Settings, get_settings
from cohendrix.edit import RegionError
from cohendrix.llm import LLMGateway, get_llm_gateway
from cohendrix.llm.models import available_models
from cohendrix.run_store import RunStore
from cohendrix.runs import recorded_edit
from cohendrix.schemas.edit import EditRequest
from cohendrix.schemas.run import RecordedResult

# How often a running request checks whether the producer has cancelled it.
CANCEL_CHECK_S = 1.0

router = APIRouter(dependencies=[Depends(require_access_key)])


def llm_gateways(
    settings: Annotated[Settings, Depends(get_settings)],
) -> Callable[[str | None], LLMGateway]:
    """Gives the gateway for a model, or for the default one."""
    return lambda model: get_llm_gateway(settings, model)


@router.post(
    "/edits",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Missing or invalid access key"},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {
            "description": "Invalid request, a model that is not offered, "
            "or a region the sketch or the limits do not allow"
        },
    },
)
async def create_edit(
    request: EditRequest,
    connection: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    gateways: Annotated[Callable[[str | None], LLMGateway], Depends(llm_gateways)],
    store: Annotated[RunStore | None, Depends(run_store)],
) -> RecordedResult:
    """Ask the LLM for one patch and check it. Nothing is applied.

    The request is kept as a run record when the server records runs (FR18).

    Closing the connection cancels the request: no further LLM call is made.
    """
    # Only listed models, so that a client cannot spend the budget on any model it likes.
    if request.model and all(
        request.model != option.id for option in available_models(settings).models
    ):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "This model is not offered. Reload the page and choose another one.",
        )
    model = request.model or settings.llm_model
    cancelled = threading.Event()
    # The LLM call blocks, so it runs in a worker thread.
    edit = asyncio.create_task(
        run_in_threadpool(
            recorded_edit, request, gateways(request.model), model, store, cancelled.is_set
        )
    )
    while not (await asyncio.wait({edit}, timeout=CANCEL_CHECK_S))[0]:
        if await connection.is_disconnected():
            cancelled.set()
    try:
        return await edit
    except RegionError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error
