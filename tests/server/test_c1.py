"""C1 protected bars (S1-25, #29). Fixtures with known verdicts, all of them correct.

The contracts are the provisional Score and Patch models. The workshop files
from S1-23 do not exist yet; these fixtures stand in for them.

Bar length is 4 quarter notes in 4/4. A region of bars 2-3 is the half-open
interval [4, 12): a note that ends at 12 is inside, and a note that ends at 4
does not enter the region.
"""

from pathlib import Path

from cohendrix.schemas.patch import AddedNote, ChangedNote, Patch
from cohendrix.schemas.region import LockedRegion
from cohendrix.schemas.score import (
    MusicalTime,
    Note,
    Score,
    TimeSignature,
    Track,
)
from cohendrix.verifier.c1 import C1Result, check_protected_bars

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "tests" / "fixtures" / "contracts"

Fact = tuple[str | None, str | None, int | None, str]


def facts(result: C1Result) -> list[Fact]:
    return [(item.note_id, item.track_id, item.bar, item.reason) for item in result.violations]


def at(numerator: int, denominator: int = 1) -> MusicalTime:
    return MusicalTime(numerator=numerator, denominator=denominator)


def make_note(
    note_id: str,
    track_id: str,
    pitch: int,
    start: tuple[int, int],
    end: tuple[int, int],
    on_index: int,
    off_index: int,
) -> Note:
    return Note(
        id=note_id,
        track_id=track_id,
        pitch=pitch,
        velocity=80,
        start=at(*start),
        end=at(*end),
        on_index=on_index,
        off_index=off_index,
        release_velocity=0,
        release_as_note_on=True,
    )


def region(*track_ids: str, start: int, end: int) -> LockedRegion:
    return LockedRegion(track_ids=list(track_ids), start_bar=start, end_bar=end)


def make_patch(
    locked: LockedRegion,
    *,
    added: list[AddedNote] | None = None,
    removed: list[str] | None = None,
    changed: list[ChangedNote] | None = None,
) -> Patch:
    return Patch(
        region=locked,
        added=added or [],
        removed=removed or [],
        changed=changed or [],
    )


def change(
    note_id: str,
    pitch: int,
    velocity: int,
    start: tuple[int, int],
    end: tuple[int, int],
) -> ChangedNote:
    return ChangedNote(
        note_id=note_id,
        pitch=pitch,
        velocity=velocity,
        start=at(*start),
        end=at(*end),
    )


def added(
    note_id: str,
    track_id: str,
    pitch: int,
    velocity: int,
    start: tuple[int, int],
    end: tuple[int, int],
) -> AddedNote:
    return AddedNote(
        id=note_id,
        track_id=track_id,
        pitch=pitch,
        velocity=velocity,
        start=at(*start),
        end=at(*end),
    )


def edge_score() -> Score:
    """Four bars. Region bars 2-3 are the interesting ones; both edges are populated."""

    melody = [
        ("before", (0, 1), (2, 1)),
        ("touch-start", (2, 1), (4, 1)),
        ("cross-start", (2, 1), (6, 1)),
        ("inside", (4, 1), (6, 1)),
        ("edge", (8, 1), (12, 1)),
        ("cross-end", (10, 1), (14, 1)),
        ("after", (12, 1), (14, 1)),
    ]
    drums = [
        ("drum-out", (0, 1), (1, 1)),
        ("drum-in", (4, 1), (5, 1)),
    ]
    return Score(
        midi_type=1,
        source_track_count=2,
        time_signature=TimeSignature(numerator=4, denominator=4),
        duration=at(16),
        tracks=[
            Track(id="melody", name="Melody", source_track=0, channel=1, is_drum=False),
            Track(id="drums", name="Drums", source_track=1, channel=10, is_drum=True),
        ],
        notes=[
            *[
                make_note(note_id, "melody", 60, start, end, index * 2, index * 2 + 1)
                for index, (note_id, start, end) in enumerate(melody)
            ],
            *[
                make_note(note_id, "drums", 36, start, end, index * 2, index * 2 + 1)
                for index, (note_id, start, end) in enumerate(drums)
            ],
        ],
        tempo_events=[],
        midi_events=[],
        bar_count=4,
    )


def test_example_files_pass_and_fail_on_the_drums_score() -> None:
    score = Score.model_validate_json((FIXTURES / "score-drums.json").read_text(encoding="utf-8"))
    valid = Patch.model_validate_json((FIXTURES / "patch-valid.json").read_text(encoding="utf-8"))
    before = score.model_dump()
    passed = check_protected_bars(score, valid, valid.region)
    assert passed.verdict == "pass"
    assert passed.violations == []
    assert score.model_dump() == before
    again = check_protected_bars(score, valid, valid.region)
    assert again.model_dump() == passed.model_dump()

    broken = Patch.model_validate_json(
        (FIXTURES / "patch-breaks-c1.json").read_text(encoding="utf-8")
    )
    assert facts(check_protected_bars(score, broken, broken.region)) == [
        (
            "note-0-4",
            "track-0-1",
            1,
            "Note note-0-4 is not on a locked track, so it is protected.",
        )
    ]


def test_note_ending_on_the_region_edge_is_inside() -> None:
    score = edge_score()
    locked = region("melody", start=2, end=3)
    # 16/2 and 24/2 are 8 and 12, the same edge, unreduced.
    edit = make_patch(locked, changed=[change("edge", 60, 70, (16, 2), (24, 2))])
    assert check_protected_bars(score, edit, locked).verdict == "pass"
    assert (
        check_protected_bars(score, make_patch(locked, removed=["edge"]), locked).verdict == "pass"
    )


def test_note_ending_on_the_region_start_is_outside_not_crossing() -> None:
    score = edge_score()
    locked = region("melody", start=2, end=3)
    edit = make_patch(locked, removed=["touch-start"])
    assert facts(check_protected_bars(score, edit, locked)) == [
        (
            "touch-start",
            "melody",
            1,
            "Note touch-start lies outside the locked bars, so it is protected.",
        )
    ]


def test_note_crossing_either_edge_is_protected() -> None:
    score = edge_score()
    locked = region("melody", start=2, end=3)
    edit = make_patch(locked, removed=["cross-start", "cross-end"])
    assert facts(check_protected_bars(score, edit, locked)) == [
        (
            "cross-start",
            "melody",
            1,
            "Note cross-start crosses the edge of the locked region, so it is protected.",
        ),
        (
            "cross-end",
            "melody",
            4,
            "Note cross-end crosses the edge of the locked region, so it is protected.",
        ),
    ]


def test_empty_region_allows_an_add_and_protects_every_existing_note() -> None:
    score = Score(
        midi_type=1,
        source_track_count=1,
        time_signature=TimeSignature(numerator=4, denominator=4),
        duration=at(8),
        tracks=[Track(id="solo", name="Solo", source_track=0, channel=1, is_drum=False)],
        notes=[make_note("only", "solo", 60, (0, 1), (1, 1), 0, 1)],
        tempo_events=[],
        midi_events=[],
        bar_count=2,
    )
    locked = region("solo", start=2, end=2)
    assert check_protected_bars(score, make_patch(locked), locked).verdict == "pass"
    assert (
        check_protected_bars(
            score,
            make_patch(locked, added=[added("new", "solo", 64, 80, (4, 1), (6, 1))]),
            locked,
        ).verdict
        == "pass"
    )
    assert facts(check_protected_bars(score, make_patch(locked, removed=["only"]), locked)) == [
        ("only", "solo", 1, "Note only lies outside the locked bars, so it is protected.")
    ]


def test_drum_track_follows_the_same_region_rule() -> None:
    """C1 does not skip drums. Key and range do; protected bars do not."""

    score = edge_score()
    locked = region("drums", start=2, end=3)
    assert (
        check_protected_bars(
            score,
            make_patch(locked, changed=[change("drum-in", 36, 110, (4, 1), (5, 1))]),
            locked,
        ).verdict
        == "pass"
    )
    assert facts(check_protected_bars(score, make_patch(locked, removed=["drum-out"]), locked)) == [
        (
            "drum-out",
            "drums",
            1,
            "Note drum-out lies outside the locked bars, so it is protected.",
        )
    ]
    assert facts(
        check_protected_bars(
            score,
            make_patch(locked, changed=[change("inside", 60, 90, (4, 1), (6, 1))]),
            locked,
        )
    ) == [
        ("inside", "melody", 2, "Note inside is not on a locked track, so it is protected."),
    ]


def test_velocity_outside_the_region_is_protected_and_inside_may_change() -> None:
    score = edge_score()
    locked = region("melody", start=2, end=3)
    assert (
        check_protected_bars(
            score,
            make_patch(locked, changed=[change("inside", 60, 70, (4, 1), (6, 1))]),
            locked,
        ).verdict
        == "pass"
    )
    assert facts(
        check_protected_bars(
            score,
            make_patch(locked, changed=[change("before", 60, 10, (0, 1), (2, 1))]),
            locked,
        )
    ) == [
        ("before", "melody", 1, "Note before lies outside the locked bars, so it is protected."),
    ]


def test_added_and_moved_notes_must_fit_entirely_inside() -> None:
    score = edge_score()
    locked = region("melody", start=2, end=3)
    assert (
        check_protected_bars(
            score,
            make_patch(locked, added=[added("on-edge", "melody", 67, 80, (8, 1), (12, 1))]),
            locked,
        ).verdict
        == "pass"
    )
    outside = make_patch(locked, added=[added("late", "melody", 67, 80, (12, 1), (14, 1))])
    crosses = make_patch(locked, added=[added("over", "melody", 67, 80, (10, 1), (14, 1))])
    other_track = make_patch(locked, added=[added("hat", "drums", 42, 80, (4, 1), (5, 1))])
    assert facts(check_protected_bars(score, outside, locked)) == [
        ("late", "melody", 4, "Added note late lies outside the locked bars."),
    ]
    assert facts(check_protected_bars(score, crosses, locked)) == [
        ("over", "melody", 4, "Added note over crosses the edge of the locked region."),
    ]
    assert facts(check_protected_bars(score, other_track, locked)) == [
        ("hat", "drums", 2, "Added note hat is not on a locked track."),
    ]
    moved = make_patch(locked, changed=[change("inside", 60, 70, (4, 1), (14, 1))])
    assert facts(check_protected_bars(score, moved, locked)) == [
        ("inside", "melody", 4, "Changed note inside crosses the edge of the locked region."),
    ]


def test_mutant_note_moved_into_a_protected_bar() -> None:
    """First NFR7 mutant: one valid patch, one note moved into a protected bar.

    Later checks (key, range, grid) add their own mutants. This one is applied
    by the test, not by a generator.
    """

    score = edge_score()
    locked = region("melody", start=2, end=3)
    valid = make_patch(locked, changed=[change("inside", 60, 70, (4, 1), (6, 1))])
    assert check_protected_bars(score, valid, locked).verdict == "pass"
    mutant = make_patch(locked, changed=[change("inside", 60, 70, (12, 1), (14, 1))])
    assert facts(check_protected_bars(score, mutant, locked)) == [
        ("inside", "melody", 4, "Changed note inside lies outside the locked bars."),
    ]


def test_unknown_note_and_duplicate_add_are_violations() -> None:
    score = edge_score()
    locked = region("melody", start=2, end=3)
    assert facts(check_protected_bars(score, make_patch(locked, removed=["missing"]), locked)) == [
        ("missing", None, None, "Note missing is not in the score."),
    ]
    edit = make_patch(locked, added=[added("inside", "melody", 60, 80, (4, 1), (6, 1))])
    assert facts(check_protected_bars(score, edit, locked)) == [
        ("inside", "melody", 2, "Added note inside already exists in the score."),
    ]


def test_region_that_is_not_on_the_score_stops_before_note_checks() -> None:
    score = edge_score()
    locked = region("nope", start=2, end=9)
    edit = make_patch(locked, removed=["before"])
    assert facts(check_protected_bars(score, edit, locked)) == [
        (None, "nope", 2, "Locked track nope is not in the score."),
        (None, None, 9, "Locked bars 2-9 do not fit this score of 4 bars."),
    ]


def test_patch_region_must_be_the_region_being_checked() -> None:
    score = edge_score()
    locked = region("melody", start=2, end=3)
    narrower = region("melody", start=2, end=2)
    assert facts(check_protected_bars(score, make_patch(narrower), locked)) == [
        (
            None,
            "melody",
            2,
            "The patch names a different region than the locked region being checked.",
        )
    ]
    reordered = region("drums", "melody", start=2, end=3)
    asked = region("melody", "drums", start=2, end=3)
    assert check_protected_bars(score, make_patch(reordered), asked).verdict == "pass"


def test_violations_keep_patch_order() -> None:
    score = edge_score()
    locked = region("melody", start=2, end=3)
    edit = make_patch(locked, removed=["before", "after"])
    assert [item[0] for item in facts(check_protected_bars(score, edit, locked))] == [
        "before",
        "after",
    ]
