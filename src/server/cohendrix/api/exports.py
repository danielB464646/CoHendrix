"""Export: a Score in, a standard `.mid` file out (FR20)."""

from fastapi import APIRouter, Depends, HTTPException, Response, status

from cohendrix.api.auth import require_access_key
from cohendrix.midi_export import MidiExportError, export_midi
from cohendrix.schemas.score import Score

router = APIRouter(dependencies=[Depends(require_access_key)])


@router.post(
    "/exports",
    response_class=Response,
    responses={
        status.HTTP_200_OK: {"content": {"audio/midi": {}}, "description": "The MIDI file"},
        status.HTTP_401_UNAUTHORIZED: {"description": "Missing or invalid access key"},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Not a Score MIDI can hold"},
    },
)
def create_export(score: Score) -> Response:
    try:
        return Response(export_midi(score), media_type="audio/midi")
    except MidiExportError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error
