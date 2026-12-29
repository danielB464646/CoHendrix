"""The likely key of a sketch, to show above the grid."""

from fastapi import APIRouter, Depends, status

from cohendrix.api.auth import require_access_key
from cohendrix.keys import KeyEstimate, estimate_key
from cohendrix.schemas.score import Score

router = APIRouter(dependencies=[Depends(require_access_key)])


@router.post(
    "/keys",
    responses={status.HTTP_401_UNAUTHORIZED: {"description": "Missing or invalid access key"}},
)
def create_key_estimate(score: Score) -> KeyEstimate:
    return estimate_key(score)
