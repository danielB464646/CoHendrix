"""Edit requests: a sketch, a region and a request in, a verified patch or an abstain out."""

from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from cohendrix.api.auth import require_access_key
from cohendrix.config import Settings, get_settings
from cohendrix.edit import RegionError, request_edit
from cohendrix.llm import LLMGateway, get_llm_gateway
from cohendrix.llm.models import available_models
from cohendrix.schemas.edit import EditRequest, EditResult

router = APIRouter(dependencies=[Depends(require_access_key)])


def llm_gateways(
    settings: Annotated[Settings, Depends(get_settings)],
) -> Callable[[str | None], LLMGateway]:
    """Gives the gateway for a model, or for the default one."""
    return lambda model: get_llm_gateway(settings, model)


# Not `async`: the LLM call blocks, so FastAPI runs this in a worker thread.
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
def create_edit(
    request: EditRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    gateways: Annotated[Callable[[str | None], LLMGateway], Depends(llm_gateways)],
) -> EditResult:
    """Ask the LLM for one patch and check it. Nothing is applied or stored."""
    # Only listed models, so that a client cannot spend the budget on any model it likes.
    if request.model and all(
        request.model != option.id for option in available_models(settings).models
    ):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "This model is not offered. Reload the page and choose another one.",
        )
    try:
        return request_edit(request, gateways(request.model))
    except RegionError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error
