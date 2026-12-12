"""Provisional Patch contract (S1-08, #11). Not frozen.

Pending the contract workshop (S1-23, #27) and approval by all four members.
Any change to this draft has to be agreed with the team.

Shape for LLM structured output (checked against a real model in S1-14, #17):
one object, three required arrays, no union and no extra fields. Note times
are integer fractions of a quarter note, the same `MusicalTime` as Score.
"""

from typing import Annotated, Self

from pydantic import Field, model_validator

from cohendrix.schemas.base import ContractModel
from cohendrix.schemas.region import LockedRegion
from cohendrix.schemas.score import MidiValue, MusicalTime

NoteId = Annotated[str, Field(min_length=1)]
# Score notes use 1-127. Velocity 0 is a MIDI note-off, not a sounding note.
Velocity = Annotated[int, Field(ge=1, le=127)]


# Who assigns `id`, the model or our code, is open until the workshop.
class AddedNote(ContractModel):
    """A note the patch adds. The id names it in the diff and in violations.

    MIDI event indexes and release fields stay on Score; this object does not
    carry them.
    """

    id: NoteId
    track_id: NoteId
    pitch: MidiValue
    velocity: Velocity
    start: MusicalTime
    end: MusicalTime

    @model_validator(mode="after")
    def validate_end(self) -> Self:
        if self.end.fraction() < self.start.fraction():
            raise ValueError("Note release precedes its onset")
        return self


class ChangedNote(ContractModel):
    """A note the patch replaces, named by the id our code assigned (T4).

    Pitch, velocity, start and end are all present. There is no partial update.
    The track does not change.
    """

    note_id: NoteId
    pitch: MidiValue
    velocity: Velocity
    start: MusicalTime
    end: MusicalTime

    @model_validator(mode="after")
    def validate_end(self) -> Self:
        if self.end.fraction() < self.start.fraction():
            raise ValueError("Note release precedes its onset")
        return self


class Patch(ContractModel):
    """Provisional draft, not frozen: one patch for one locked region (S1-08, #11).

    Pending the contract workshop (S1-23, #27) and approval by all four members.
    The patch may add, remove and change notes only. It has no fields for
    controllers, pitch bend, program changes or tempo (ARD 3.4).
    """

    region: LockedRegion
    added: list[AddedNote]
    removed: list[NoteId]
    changed: list[ChangedNote]

    @model_validator(mode="after")
    def validate_note_ids(self) -> Self:
        removed = list(self.removed)
        changed = [note.note_id for note in self.changed]
        added = [note.id for note in self.added]
        if (
            len(set(removed)) != len(removed)
            or len(set(changed)) != len(changed)
            or len(set(added)) != len(added)
        ):
            raise ValueError("Note ids must be unique within the patch")
        if set(removed) & set(changed) or set(removed) & set(added) or set(changed) & set(added):
            raise ValueError("A note id appears in more than one patch operation")
        return self
