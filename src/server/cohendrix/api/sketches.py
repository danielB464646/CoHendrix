"""Sketch upload (S1-06): a `.mid` file in, its Score out."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status

from cohendrix.api.auth import require_access_key
from cohendrix.config import Settings, get_settings
from cohendrix.midi_import import MidiImportError, import_midi
from cohendrix.schemas.score import Score

router = APIRouter(dependencies=[Depends(require_access_key)])


@router.post(
    "/sketches",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Missing or invalid access key"},
        status.HTTP_413_CONTENT_TOO_LARGE: {"description": "File too large"},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {
            "description": "Not a MIDI file the Score can represent (FR25)"
        },
    },
)
async def upload_sketch(
    file: UploadFile,
    settings: Annotated[Settings, Depends(get_settings)],
) -> Score:
    """Import an uploaded MIDI sketch and return its Score. Nothing is stored yet."""
    limit = settings.max_upload_bytes
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(
            status.HTTP_413_CONTENT_TOO_LARGE,
            f"File is larger than the {limit // 1024} KiB limit",
        )
    try:
        return import_midi(data)
    except MidiImportError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error
