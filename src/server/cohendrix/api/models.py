"""The models the producer can choose from (FR24)."""

from typing import Annotated

from fastapi import APIRouter, Depends, status

from cohendrix.api.auth import require_access_key
from cohendrix.config import Settings, get_settings
from cohendrix.llm.models import ModelList, available_models

router = APIRouter(dependencies=[Depends(require_access_key)])


@router.get(
    "/models",
    responses={status.HTTP_401_UNAUTHORIZED: {"description": "Missing or invalid access key"}},
)
def list_models(settings: Annotated[Settings, Depends(get_settings)]) -> ModelList:
    return available_models(settings)
