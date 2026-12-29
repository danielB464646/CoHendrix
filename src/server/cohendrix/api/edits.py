"""Edit requests: a sketch, a region and a request in, a verified patch or an abstain out."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from cohendrix.api.auth import require_access_key
from cohendrix.config import Settings, get_settings
from cohendrix.edit import RegionError, request_edit
from cohendrix.llm import LLMGateway, get_llm_gateway
from cohendrix.schemas.edit import EditRequest, EditResult

router = APIRouter(dependencies=[Depends(require_access_key)])


def llm_gateway(settings: Annotated[Settings, Depends(get_settings)]) -> LLMGateway:
    return get_llm_gateway(settings)


# Not `async`: the LLM call blocks, so FastAPI runs this in a worker thread.
@router.post(
    "/edits",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Missing or invalid access key"},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {
            "description": "Invalid request, or a region the sketch or the limits do not allow"
        },
    },
)
def create_edit(
    request: EditRequest, gateway: Annotated[LLMGateway, Depends(llm_gateway)]
) -> EditResult:
    """Ask the LLM for one patch and check it. Nothing is applied or stored."""
    try:
        return request_edit(request, gateway)
    except RegionError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error
