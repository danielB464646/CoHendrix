"""MIDI export and applying patches: import -> export -> import loses nothing (NFR10)."""

import json
import random
from fractions import Fraction
from io import BytesIO
from pathlib import Path

import mido
import pytest
from tests.server.test_midi_import import crossing_example, drums_example, midi_bytes

from cohendrix.midi_export import MidiExportError, export_midi, same_music
from cohendrix.midi_import import import_midi
from cohendrix.patching import apply_patch
from cohendrix.schemas.patch import AddedNote, ChangedNote, Patch
from cohendrix.schemas.region import LockedRegion
from cohendrix.schemas.score import MusicalTime, Note, Score
from cohendrix.verifier.c1 import check_protected_bars

CONTRACTS = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "contracts"


def at(value: Fraction | int | str) -> MusicalTime:
    return MusicalTime.from_fraction(Fraction(value))


def sketch(ppq: int = 480) -> Score:
    """Type 1, four bars: bass and drums, one quarter note per beat, short last bar."""
    midi = mido.MidiFile(type=1, ticks_per_beat=ppq)
    for name, channel in (("Bass", 0), ("Drums", 9)):
        track = midi.add_track(name)
        track.append(mido.Message("program_change", channel=channel, program=3))
        for beat in range(15):
            note = 36 + beat % 5
            track.append(mido.Message("note_on", channel=channel, note=note, velocity=90))
            track.append(mido.Message("note_off", channel=channel, note=note, time=ppq))
    return import_midi(midi_bytes(midi))


def region(start: int, end: int) -> LockedRegion:
    return LockedRegion(track_ids=["track-0-1"], start_bar=start, end_bar=end)


def added(start: Fraction | int | str, end: Fraction | int | str, pitch: int = 60) -> AddedNote:
    return AddedNote(
        id="added-1", track_id="track-0-1", pitch=pitch, velocity=80, start=at(start), end=at(end)
    )


def events_example() -> bytes:
    """Meta text over 127 bytes, sysex, unknown meta, key signature, controllers."""
    midi = mido.MidiFile(type=0, ticks_per_beat=96)
    track = midi.add_track("Sketch é")
    track.extend(
        [
            mido.MetaMessage("text", text="x" * 300),
            mido.MetaMessage("key_signature", key="F#m"),
            mido.UnknownMetaMessage(0x60, data=[1, 2, 3]),
            mido.Message("sysex", data=[1, 2, 3]),
            mido.Message("control_change", channel=2, control=7, value=99, time=5),
            mido.Message("note_on", channel=2, note=64, velocity=1),
            mido.Message("note_off", channel=2, note=64, velocity=127, time=7),
        ]
    )
    return midi_bytes(midi)


def smpte_example() -> bytes:
    midi = mido.MidiFile(type=0, ticks_per_beat=-(25 << 8) + 40)
    track = midi.add_track("SMPTE")
    track.append(mido.Message("note_on", note=60, velocity=9, time=333))
    track.append(mido.Message("note_off", note=60, time=500))
    return midi_bytes(midi)


@pytest.mark.parametrize(
    "data",
    [
        drums_example(),
        crossing_example(),
        crossing_example(ppq=960),
        crossing_example(ppq=100),
        events_example(),
        smpte_example(),
    ],
    ids=["type-0", "type-1", "ppq-960", "ppq-100", "events", "smpte"],
)
def test_round_trip_is_identical(data: bytes) -> None:
    score = import_midi(data)
    assert import_midi(export_midi(score)) == score


def test_export_uses_a_resolution_daws_know() -> None:
    assert mido.MidiFile(file=BytesIO(export_midi(sketch(ppq=24)))).ticks_per_beat == 480


def test_invalid_event_is_reported() -> None:
    score = import_midi(drums_example())
    broken = score.midi_events[0].model_copy(update={"message_hex": "90"})
    with pytest.raises(MidiExportError, match="invalid"):
        export_midi(score.model_copy(update={"midi_events": [broken, *score.midi_events[1:]]}))


def test_apply_adds_removes_and_changes() -> None:
    score = sketch()
    first, second = [note for note in score.notes if note.track_id == "track-0-1"][4:6]
    patch = Patch(
        region=region(2, 2),
        added=[added("11/2", 6)],
        removed=[first.id],
        changed=[
            ChangedNote(note_id=second.id, pitch=50, velocity=1, start=second.start, end=at("11/2"))
        ],
    )
    result = apply_patch(score, patch)

    assert len(result.notes) == len(score.notes)
    by_id = {note.id: note for note in result.notes}
    assert first.id not in by_id
    assert (by_id[second.id].pitch, by_id[second.id].end) == (50, at("11/2"))
    assert by_id["added-1"].start == at("11/2")
    assert same_music(import_midi(export_midi(result)), result)


def test_a_new_note_may_ring_to_the_end_of_a_short_last_bar() -> None:
    score = sketch()
    assert score.duration == at(15)
    result = apply_patch(
        score, Patch(region=region(4, 4), added=[added(15, 16)], removed=[], changed=[])
    )
    assert result.duration == at(16)
    assert result.bar_count == score.bar_count
    assert same_music(import_midi(export_midi(result)), result)


def test_a_repeated_pitch_is_released_before_it_sounds_again() -> None:
    score = sketch()
    bass = [note for note in score.notes if note.track_id == "track-0-1"]
    # Bar 2 starts with pitch 40; the new note of that pitch follows it directly.
    assert bass[4].pitch == 40
    patch = Patch(region=region(2, 2), added=[added(5, 6, pitch=40)], removed=[], changed=[])
    result = apply_patch(score, patch)
    assert same_music(import_midi(export_midi(result)), result)


def test_nested_notes_of_one_pitch_do_not_survive_export() -> None:
    """Why `request_edit` reads the file back before it calls an edit verified."""
    score = sketch()
    nested = Patch(
        region=region(2, 2), added=[added("17/4", "9/2", pitch=40)], removed=[], changed=[]
    )
    result = apply_patch(score, nested)
    assert not same_music(import_midi(export_midi(result)), result)


def test_random_patches_leave_everything_else_alone() -> None:
    """FR4 on the exported file: outside the region, the same notes before and after."""
    score = sketch()
    chooser = random.Random(29)
    kept_as_written = 0
    for _ in range(150):
        start_bar = chooser.randint(1, 4)
        end_bar = chooser.randint(start_bar, 4)
        low, high = (start_bar - 1) * 4, end_bar * 4
        inside = [
            note
            for note in score.notes
            if note.track_id == "track-0-1"
            and low <= note.start.fraction()
            and note.end.fraction() <= high
        ]
        chosen = chooser.sample(inside, k=min(len(inside), chooser.randint(0, 4)))
        half = len(chosen) // 2

        def span(low: int = low, high: int = high) -> tuple[MusicalTime, MusicalTime]:
            steps = sorted(chooser.sample(range(low * 12, high * 12 + 1), k=2))
            return at(Fraction(steps[0], 12)), at(Fraction(steps[1], 12))

        new: list[AddedNote] = []
        for number in range(chooser.randint(0, 4)):
            begin, finish = span()
            extra = added(begin.fraction(), finish.fraction(), pitch=chooser.randint(36, 44))
            new.append(extra.model_copy(update={"id": f"added-{number}"}))
        changed: list[ChangedNote] = []
        for note in chosen[half:]:
            begin, finish = span()
            changed.append(
                ChangedNote(note_id=note.id, pitch=38, velocity=5, start=begin, end=finish)
            )
        locked = region(start_bar, end_bar)
        patch = Patch(
            region=locked, added=new, removed=[note.id for note in chosen[:half]], changed=changed
        )
        assert check_protected_bars(score, patch, locked).verdict == "pass"

        result = apply_patch(score, patch)
        read_back = import_midi(export_midi(result))
        if not same_music(read_back, result):
            continue  # `request_edit` abstains on these
        kept_as_written += 1
        ids = {note.id for note in inside}
        protected = [_sound(note) for note in score.notes if note.id not in ids]
        after = [_sound(note) for note in read_back.notes]
        for sound in protected:
            after.remove(sound)
        assert len(after) == len(inside) - len(patch.removed) + len(new)
        assert [event.message_hex for event in read_back.midi_events] == [
            event.message_hex for event in score.midi_events
        ]
    assert kept_as_written > 50


def _sound(note: Note) -> tuple[object, ...]:
    return (note.track_id, note.pitch, note.velocity, note.start, note.end, note.release_velocity)


def test_contract_example_survives_export() -> None:
    raw = (CONTRACTS / "score-drums.json").read_text(encoding="utf-8")
    score = Score.model_validate_json(raw)
    patch = Patch.model_validate(json.loads((CONTRACTS / "patch-valid.json").read_text("utf-8")))
    result = apply_patch(score, patch)
    assert same_music(import_midi(export_midi(result)), result)
