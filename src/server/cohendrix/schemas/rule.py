"""The Rule contract (S1-09, #12). Frozen: see `docs/architecture/contracts.md`.

A change needs approval from all four stewards. The four types are
ARD Table 9. Each rule has a status (FR11) and a source (FR10, FR15).
"""

from typing import Annotated, Literal, Self

from pydantic import ConfigDict, Field, RootModel, model_validator

from cohendrix.schemas.base import ContractModel
from cohendrix.schemas.region import LockedRegion
from cohendrix.schemas.score import MidiValue, MusicalTime

# `sketch`: suggested from the sketch (FR10).
# `stated_constraint`: translated from words the producer wrote (FR15).
RuleSource = Literal["sketch", "stated_constraint"]
RuleStatus = Literal["suggested", "confirmed", "rejected"]
PitchClass = Annotated[int, Field(ge=0, le=11)]


class RuleCore(ContractModel):
    """Identity, status and source of the three style rules: key, range and grid.

    `id` is assigned by our code so a suggestion can be confirmed or rejected.
    An edit is a confirmed rule with the edited value, not a fourth status.
    """

    id: str = Field(min_length=1)
    status: RuleStatus
    source: RuleSource


class LockedRegionRule(ContractModel):
    """The tracks and bars of one request (Table 9).

    The producer sets it, so it is never a suggestion that waits for confirmation.
    """

    # Bar fields match LockedRegion. The validator constructs that model so the
    # two cannot disagree.

    id: str = Field(min_length=1)
    status: Literal["confirmed"]
    source: Literal["producer"]
    type: Literal["locked_region"]
    track_ids: list[str] = Field(min_length=1)
    start_bar: int = Field(ge=1)
    end_bar: int = Field(ge=1)

    @model_validator(mode="after")
    def validate_region(self) -> Self:
        LockedRegion(
            track_ids=list(self.track_ids),
            start_bar=self.start_bar,
            end_bar=self.end_bar,
        )
        return self


class KeyRule(RuleCore):
    """Allowed pitch classes, 0-11 with C = 0. The whole sketch except drum tracks.

    A confirmed rule stores one set. The ranked alternatives FR10 shows before
    the producer picks are not part of this object.

    `name` is what the producer sees, such as "A minor". C major and A minor have the
    same pitch classes, so the set alone cannot name the key. Checks use only the set.
    """

    type: Literal["key"]
    name: str = Field(min_length=1)
    pitch_classes: list[PitchClass] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_pitch_classes(self) -> Self:
        if len(set(self.pitch_classes)) != len(self.pitch_classes):
            raise ValueError("pitch classes must be unique")
        return self


class PitchRangeRule(RuleCore):
    """Lowest and highest pitch, inclusive, for one track. Not for drum tracks.

    Whether the named track is a drum track is checked later, not by this schema.
    """

    type: Literal["pitch_range"]
    track_id: str = Field(min_length=1)
    lowest: MidiValue
    highest: MidiValue

    @model_validator(mode="after")
    def validate_span(self) -> Self:
        if self.lowest > self.highest:
            raise ValueError("lowest pitch is above highest")
        return self


class RhythmGridRule(RuleCore):
    """A step size for the whole sketch, including drum tracks.

    The step is a duration in quarter notes, the same fractions as Score.
    A 1/16 grid in 4/4 is a step of 1/4. The tolerance is plus or minus 1/8 of the step
    (Table 9) and is not stored: a rule cannot set a different one.
    """

    type: Literal["rhythm_grid"]
    step: MusicalTime

    @model_validator(mode="after")
    def validate_step(self) -> Self:
        if self.step.fraction() <= 0:
            raise ValueError("rhythm grid step must be positive")
        return self


RuleVariant = Annotated[
    LockedRegionRule | KeyRule | PitchRangeRule | RhythmGridRule,
    Field(discriminator="type"),
]


class Rule(RootModel[RuleVariant]):
    """One checkable rule (S1-09, #12).

    `type` selects one of the four ARD Table 9 variants.
    """

    # RootModel does not allow `extra` in model_config. Each variant rejects
    # unknown fields on its own.
    model_config = ConfigDict(strict=True, frozen=True)
    root: RuleVariant
