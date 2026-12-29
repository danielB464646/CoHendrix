"""Apply a patch to a Score. Our code fills in what the patch does not carry (#11).

A patch has no MIDI event indexes and no release fields. New events are placed
among the events already at that time, and each touched source track is numbered
again. Untouched events keep their order, and notes keep their ids.
"""

from collections import defaultdict
from dataclasses import dataclass
from fractions import Fraction

from cohendrix.schemas.patch import Patch
from cohendrix.schemas.score import MidiEvent, MusicalTime, Note, Score

# Order of events at the same time.
_NEW_RELEASE, _KEPT, _NEW_ONSET, _NEW_INSTANT_RELEASE, _END_OF_TRACK = range(5)

# What a DAW writes when it does not record how a key was released.
_DEFAULT_RELEASE_VELOCITY = 64


@dataclass(frozen=True)
class _Draft:
    """A note of the new Score. An index is None when that end is new or moved."""

    id: str
    track_id: str
    pitch: int
    velocity: int
    start: MusicalTime
    end: MusicalTime
    on_index: int | None
    off_index: int | None
    release_velocity: int
    release_as_note_on: bool


def apply_patch(score: Score, patch: Patch) -> Score:
    """Return a new Score with the patch applied. Run C1 first: this does not check it.

    Raises `ValueError` if the result is not a valid Score.
    """
    source_of = {track.id: track.source_track for track in score.tracks}
    changes = {change.note_id: change for change in patch.changed}
    removed = set(patch.removed)

    drafts: list[_Draft] = []
    for note in score.notes:
        if note.id in removed:
            continue
        new = changes.get(note.id, note)
        drafts.append(
            _Draft(
                id=note.id,
                track_id=note.track_id,
                pitch=new.pitch,
                velocity=new.velocity,
                start=_reduced(new.start),
                end=_reduced(new.end),
                on_index=note.on_index if new.start.fraction() == note.start.fraction() else None,
                off_index=note.off_index if new.end.fraction() == note.end.fraction() else None,
                release_velocity=note.release_velocity,
                release_as_note_on=note.release_as_note_on,
            )
        )
    drafts.extend(
        _Draft(
            id=added.id,
            track_id=added.track_id,
            pitch=added.pitch,
            velocity=added.velocity,
            start=_reduced(added.start),
            end=_reduced(added.end),
            on_index=None,
            off_index=None,
            release_velocity=_DEFAULT_RELEASE_VELOCITY,
            release_as_note_on=False,
        )
        for added in patch.added
    )

    # A new note may ring past the old end of its track, up to the end of the last bar.
    track_end: dict[int, Fraction] = defaultdict(Fraction)
    for draft in drafts:
        source = source_of[draft.track_id]
        track_end[source] = max(track_end[source], draft.end.fraction())

    def moved_time(event: MidiEvent) -> MusicalTime:
        if event.type != "end_of_track":
            return event.time
        return MusicalTime.from_fraction(max(event.time.fraction(), track_end[event.source_track]))

    midi_events = [
        event.model_copy(update={"time": moved_time(event)}) for event in score.midi_events
    ]

    # (time, order at that time, tie-breaker, key), per source track.
    Slot = tuple[Fraction, int, Fraction, tuple[str, int]]
    slots: dict[int, list[Slot]] = defaultdict(list)
    for position, draft in enumerate(drafts):
        source, start, end = source_of[draft.track_id], draft.start.fraction(), draft.end.fraction()
        if draft.on_index is None:
            # Shorter first: a release ends the oldest note of its pitch.
            slots[source].append((start, _NEW_ONSET, end, ("on", position)))
        else:
            slots[source].append((start, _KEPT, Fraction(draft.on_index), ("on", position)))
        if draft.off_index is None:
            order = _NEW_INSTANT_RELEASE if start == end else _NEW_RELEASE
            slots[source].append((end, order, start, ("off", position)))
        else:
            slots[source].append((end, _KEPT, Fraction(draft.off_index), ("off", position)))
    for position, event in enumerate(midi_events):
        order = _END_OF_TRACK if event.type == "end_of_track" else _KEPT
        slots[event.source_track].append(
            (event.time.fraction(), order, Fraction(event.event_index), ("midi", position))
        )
    for position, tempo in enumerate(score.tempo_events):
        slots[tempo.source_track].append(
            (tempo.time.fraction(), _KEPT, Fraction(tempo.event_index), ("tempo", position))
        )
    index = {
        key: number for events in slots.values() for number, (*_, key) in enumerate(sorted(events))
    }

    notes = [
        Note(
            id=draft.id,
            track_id=draft.track_id,
            pitch=draft.pitch,
            velocity=draft.velocity,
            start=draft.start,
            end=draft.end,
            on_index=index["on", position],
            off_index=index["off", position],
            release_velocity=draft.release_velocity,
            release_as_note_on=draft.release_as_note_on,
        )
        for position, draft in enumerate(drafts)
    ]
    notes.sort(key=lambda note: (note.start.fraction(), source_of[note.track_id], note.on_index))
    duration = MusicalTime.from_fraction(max(score.duration.fraction(), *track_end.values()))
    return Score(
        midi_type=score.midi_type,
        source_track_count=score.source_track_count,
        time_signature=score.time_signature,
        duration=duration,
        tracks=score.tracks,
        notes=notes,
        tempo_events=[
            tempo.model_copy(update={"event_index": index["tempo", position]})
            for position, tempo in enumerate(score.tempo_events)
        ],
        midi_events=[
            event.model_copy(update={"event_index": index["midi", position]})
            for position, event in enumerate(midi_events)
        ],
        bar_count=Score.count_bars(score.time_signature, duration, notes),
    )


def _reduced(time: MusicalTime) -> MusicalTime:
    """The LLM may write 34/2. Import writes 17/1, and Scores compare field by field."""
    return MusicalTime.from_fraction(time.fraction())
