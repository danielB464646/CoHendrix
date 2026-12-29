"""Sketch upload (S1-06): a `.mid` file in, its Score out."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, status

from cohendrix.api.auth import require_access_key
from cohendrix.config import Settings, get_settings
from cohendrix.midi_import import MidiImportError, read_sketch
from cohendrix.schemas.score import Score

# A header, not a Score field: the notice is about the upload, not part of the sketch.
IMPORT_NOTICE_HEADER = "X-Import-Notice"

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
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
) -> Score:
    """Import an uploaded MIDI sketch and return its Score. Nothing is stored yet.

    `X-Import-Notice` says what the importer repaired, if anything.
    """
    limit = settings.max_upload_bytes
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(
            status.HTTP_413_CONTENT_TOO_LARGE,
            f"File is larger than the {limit // 1024} KiB limit",
        )
    try:
        sketch = read_sketch(data)
    except MidiImportError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error
    if sketch.closed_notes:
        response.headers[IMPORT_NOTICE_HEADER] = _closed_notes_notice(sketch.closed_notes)
    return sketch.score


def _closed_notes_notice(count: int) -> str:
    notes = "1 note has" if count == 1 else f"{count} notes have"
    return (
        f"{notes} no end in the file. We ended each one at the next note of the same pitch, "
        "or at the end of its track."
    )
