"""One edit request and its result: what `POST /edits` takes and returns."""

from typing import Annotated, Literal, Self

from pydantic import StringConstraints, model_validator

from cohendrix.schemas.base import ContractModel
from cohendrix.schemas.patch import Patch
from cohendrix.schemas.region import LockedRegion
from cohendrix.schemas.score import Score
from cohendrix.verifier.c1 import C1Result

# Largest region of one request (NFR4, FR25).
MAX_REGION_BARS = 16
MAX_REGION_TRACKS = 4

# The upper limit only keeps a runaway request from being sent to the LLM.
RequestText = Annotated[
    str,
    # No NUL character: the database cannot store one in text.
    StringConstraints(strip_whitespace=True, min_length=1, max_length=2000, pattern=r"^[^\x00]*$"),
]


class EditRequest(ContractModel):
    """The sketch, the one region that may change, and the request (FR2).

    The client sends the Score with every request.
    """

    score: Score
    region: LockedRegion
    text: RequestText
    # One of `GET /models`; the server's default without it (FR24).
    model: str | None = None


class EditResult(ContractModel):
    """A patch that passed every check, or an abstain with the reason (FR17).

    A patch that failed a check is never returned, so a client cannot apply it.
    """

    outcome: Literal["verified", "abstained"]
    patch: Patch | None
    # The sketch with the patch applied, for the producer to accept or reject as a whole (FR5).
    score: Score | None
    check: C1Result | None
    reason: str | None
    model: str | None

    @model_validator(mode="after")
    def only_a_verified_patch(self) -> Self:
        passed = self.check is not None and self.check.verdict == "pass"
        if self.outcome == "verified" and (self.patch is None or self.score is None or not passed):
            raise ValueError("a verified result needs a patch that passed the check, and its Score")
        if self.outcome == "abstained" and (
            self.patch is not None or self.score is not None or not self.reason
        ):
            raise ValueError("an abstain has a reason and no patch")
        return self
