"""C1, protected bars (S1-25, #29). A pure check. No LLM and no I/O.

Provisional until the Patch and Score contracts are agreed (S1-23, #27).

ARD 3.4, as the issue states it:

- A note is in the region only if it is on a locked track and both starts and
  ends inside the locked bars.
- A note that crosses either edge is protected, even if part of it lies inside.
- Notes the patch adds or changes must fit entirely inside the region.
- Velocity may change only for notes in the region. Velocity is a field of the
  note, so a change to it follows the same inside-the-region rule.
- The patch changes no other event. The Patch schema has no such fields, so
  this function never sees a controller, pitch bend, program change or tempo.

Bars count from 1. Bar length is `4 * numerator / denominator` quarter notes,
the same rule as Score. A note that ends exactly on a bar line does not enter
the next bar, so a note that ends exactly on the region's end is inside, and
a note that ends exactly on the region's start does not enter it.

The locked region passed in is the one being checked. The patch also names a
region; if the two differ, that is a violation. Track order does not matter.
A remove or change aimed at a note that is not entirely inside is a violation
even when the new values equal the old ones: the operation names that note.
"""

from fractions import Fraction
from typing import Literal, Self

from pydantic import model_validator

from cohendrix.schemas.base import ContractModel
from cohendrix.schemas.patch import Patch
from cohendrix.schemas.region import LockedRegion
from cohendrix.schemas.score import Note, Score, TimeSignature

Placement = Literal["inside", "outside", "crosses"]
OffRegion = Literal["track", "outside", "crosses"]


class C1Violation(ContractModel):
    """One exact C1 failure. Note, track and bar are set when the failure has them."""

    note_id: str | None
    track_id: str | None
    bar: int | None
    reason: str


class C1Result(ContractModel):
    """Pass only when `violations` is empty."""

    verdict: Literal["pass", "fail"]
    violations: list[C1Violation]

    @model_validator(mode="after")
    def verdict_matches_violations(self) -> Self:
        failed = bool(self.violations)
        if (self.verdict == "fail") is not failed:
            raise ValueError("pass has no violations and fail names at least one")
        return self


def check_protected_bars(score: Score, patch: Patch, region: LockedRegion) -> C1Result:
    """Return pass or fail, and every exact violation, in patch order.

    Deterministic: the same score, patch and region always give the same result.
    Neither argument is modified.
    """

    violations = _region_violations(score, region)
    if not _same_region(patch.region, region):
        violations.append(
            C1Violation(
                note_id=None,
                track_id=region.track_ids[0],
                bar=region.start_bar,
                reason="The patch names a different region than the locked region being checked.",
            )
        )
    # A region that is not on this score has no inside, so note checks would
    # invent bars. Report the region and stop.
    if _region_is_unusable(score, region):
        return _result(violations)

    notes = {note.id: note for note in score.notes}
    locked = set(region.track_ids)
    bounds = _bounds(region, score.time_signature)
    meter = score.time_signature
    for note_id in patch.removed:
        violations.extend(_removed(notes, note_id, region, meter, locked, bounds))
    for change in patch.changed:
        original = notes.get(change.note_id)
        if original is None:
            violations.append(_unknown(change.note_id))
            continue
        protected = _protected_note(original, region, meter, locked, bounds)
        if protected is not None:
            violations.append(protected)
            continue
        moved = _must_fit(
            change.note_id,
            original.track_id,
            change.start.fraction(),
            change.end.fraction(),
            region,
            meter,
            locked,
            bounds,
            operation="changed",
        )
        if moved is not None:
            violations.append(moved)
    for added in patch.added:
        bar = _bar_number(added.start.fraction(), meter)
        if added.id in notes:
            violations.append(
                C1Violation(
                    note_id=added.id,
                    track_id=added.track_id,
                    bar=bar,
                    reason=f"Added note {added.id} already exists in the score.",
                )
            )
        placed = _must_fit(
            added.id,
            added.track_id,
            added.start.fraction(),
            added.end.fraction(),
            region,
            meter,
            locked,
            bounds,
            operation="added",
        )
        if placed is not None:
            violations.append(placed)
    return _result(violations)


def _result(violations: list[C1Violation]) -> C1Result:
    if not violations:
        return C1Result(verdict="pass", violations=[])
    return C1Result(verdict="fail", violations=violations)


def _region_is_unusable(score: Score, region: LockedRegion) -> bool:
    known = {track.id for track in score.tracks}
    if any(track_id not in known for track_id in region.track_ids):
        return True
    return region.start_bar > score.bar_count or region.end_bar > score.bar_count


def _region_violations(score: Score, region: LockedRegion) -> list[C1Violation]:
    known = {track.id for track in score.tracks}
    violations: list[C1Violation] = []
    for track_id in region.track_ids:
        if track_id not in known:
            violations.append(
                C1Violation(
                    note_id=None,
                    track_id=track_id,
                    bar=region.start_bar,
                    reason=f"Locked track {track_id} is not in the score.",
                )
            )
    if region.start_bar > score.bar_count or region.end_bar > score.bar_count:
        violations.append(
            C1Violation(
                note_id=None,
                track_id=None,
                bar=region.end_bar,
                reason=(
                    f"Locked bars {region.start_bar}-{region.end_bar} do not fit "
                    f"this score of {score.bar_count} bars."
                ),
            )
        )
    return violations


def _same_region(patch_region: LockedRegion, region: LockedRegion) -> bool:
    return (
        set(patch_region.track_ids) == set(region.track_ids)
        and patch_region.start_bar == region.start_bar
        and patch_region.end_bar == region.end_bar
    )


def _unknown(note_id: str) -> C1Violation:
    return C1Violation(
        note_id=note_id,
        track_id=None,
        bar=None,
        reason=f"Note {note_id} is not in the score.",
    )


def _removed(
    notes: dict[str, Note],
    note_id: str,
    region: LockedRegion,
    meter: TimeSignature,
    locked: set[str],
    bounds: tuple[Fraction, Fraction],
) -> list[C1Violation]:
    note = notes.get(note_id)
    if note is None:
        return [_unknown(note_id)]
    protected = _protected_note(note, region, meter, locked, bounds)
    if protected is None:
        return []
    return [protected]


def _protected_note(
    note: Note,
    region: LockedRegion,
    meter: TimeSignature,
    locked: set[str],
    bounds: tuple[Fraction, Fraction],
) -> C1Violation | None:
    start = note.start.fraction()
    end = note.end.fraction()
    kind = _off_region(note.track_id, start, end, locked, bounds)
    if kind is None:
        return None
    return _note_violation(note.id, note.track_id, start, end, region, meter, kind, "protected")


def _must_fit(
    note_id: str,
    track_id: str,
    start: Fraction,
    end: Fraction,
    region: LockedRegion,
    meter: TimeSignature,
    locked: set[str],
    bounds: tuple[Fraction, Fraction],
    *,
    operation: Literal["added", "changed"],
) -> C1Violation | None:
    kind = _off_region(track_id, start, end, locked, bounds)
    if kind is None:
        return None
    return _note_violation(note_id, track_id, start, end, region, meter, kind, operation)


def _off_region(
    track_id: str,
    start: Fraction,
    end: Fraction,
    locked: set[str],
    bounds: tuple[Fraction, Fraction],
) -> OffRegion | None:
    if track_id not in locked:
        return "track"
    kind = _classify(start, end, bounds[0], bounds[1])
    if kind == "inside":
        return None
    return kind


def _note_violation(
    note_id: str,
    track_id: str,
    start: Fraction,
    end: Fraction,
    region: LockedRegion,
    meter: TimeSignature,
    kind: OffRegion,
    operation: Literal["protected", "added", "changed"],
) -> C1Violation:
    if operation == "protected":
        reason = {
            "track": f"Note {note_id} is not on a locked track, so it is protected.",
            "outside": f"Note {note_id} lies outside the locked bars, so it is protected.",
            "crosses": f"Note {note_id} crosses the edge of the locked region, so it is protected.",
        }[kind]
    elif operation == "added":
        reason = {
            "track": f"Added note {note_id} is not on a locked track.",
            "outside": f"Added note {note_id} lies outside the locked bars.",
            "crosses": f"Added note {note_id} crosses the edge of the locked region.",
        }[kind]
    else:
        reason = {
            "track": f"Changed note {note_id} is not on a locked track.",
            "outside": f"Changed note {note_id} lies outside the locked bars.",
            "crosses": f"Changed note {note_id} crosses the edge of the locked region.",
        }[kind]
    return C1Violation(
        note_id=note_id,
        track_id=track_id,
        bar=_locate(start, region, meter, kind),
        reason=reason,
    )


def _classify(
    start: Fraction, end: Fraction, region_start: Fraction, region_end: Fraction
) -> Placement:
    """Where the sounding interval sits relative to the half-open region."""

    entirely = start >= region_start and end <= region_end and start < region_end
    if entirely:
        return "inside"
    if start != end:
        overlap_start = max(start, region_start)
        overlap_end = min(end, region_end)
        if overlap_start < overlap_end:
            return "crosses"
    return "outside"


def _bounds(region: LockedRegion, meter: TimeSignature) -> tuple[Fraction, Fraction]:
    length = meter.bar_length()
    return (region.start_bar - 1) * length, region.end_bar * length


def _bar_number(time: Fraction, meter: TimeSignature) -> int:
    """1-based bar that contains `time`. A time on a bar line starts the next bar."""

    return int(time // meter.bar_length()) + 1


def _locate(start: Fraction, region: LockedRegion, meter: TimeSignature, kind: OffRegion) -> int:
    """Bar to show. A note that starts inside and then crosses reports the next bar."""

    start_bar = _bar_number(start, meter)
    if kind == "crosses" and region.start_bar <= start_bar <= region.end_bar:
        return region.end_bar + 1
    return start_bar
