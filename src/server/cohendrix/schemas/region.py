"""The locked region: the tracks and bars one request may change (FR2, ARD 3.4)."""

from typing import Self

from pydantic import Field, model_validator

from cohendrix.schemas.base import ContractModel


class LockedRegion(ContractModel):
    """Tracks and an inclusive bar range. Bars count from 1.

    The range is contiguous. A note is inside it only when the check in
    `cohendrix.verifier.c1` says so (ARD 3.4).
    """

    track_ids: list[str] = Field(min_length=1)
    start_bar: int = Field(ge=1)
    end_bar: int = Field(ge=1)

    @model_validator(mode="after")
    def validate_region(self) -> Self:
        if self.end_bar < self.start_bar:
            raise ValueError("end_bar precedes start_bar")
        if len(set(self.track_ids)) != len(self.track_ids):
            raise ValueError("track_ids must be unique")
        return self
