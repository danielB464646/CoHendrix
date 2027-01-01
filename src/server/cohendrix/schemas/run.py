"""The run record of one edit request (FR18): what was asked, answered and decided."""

from datetime import datetime
from typing import Literal

from cohendrix.schemas.base import ContractModel
from cohendrix.schemas.edit import EditRequest, EditResult
from cohendrix.schemas.rule import Rule
from cohendrix.verifier.c1 import C1Result

Decision = Literal["accepted", "rejected"]
RunStatus = Literal[
    "running",  # also left on a run that a server stop cut off
    "ready",  # a verified patch the producer has not decided on
    "accepted",
    "rejected",
    "blocked",  # our code refused every patch
    "failed",  # the LLM gave no answer
    "cancelled",
]


class Attempt(ContractModel):
    """One LLM call: its reply or its error, and what our code made of it."""

    reply: str | None = None
    error: Literal["error", "timeout", "refused"] | None = None
    error_detail: str | None = None
    model: str | None = None
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    cost_usd: float | None = None
    # Time in the LLM, and then in our own code (NFR1).
    latency_s: float
    processing_s: float = 0.0
    check: C1Result | None = None
    # Why our code refused the reply; `None` for a patch that passed.
    problem: str | None = None


class RunSummary(ContractModel):
    """One line of the history."""

    id: str
    created_at: datetime
    status: RunStatus
    text: str
    model: str
    llm_calls: int
    duration_s: float | None
    decided_at: datetime | None


class Run(RunSummary):
    """Everything about one request. `cohendrix.runs.replay` runs it again (NFR9)."""

    # Holds the sketch the request ran on, and the locked region.
    request: EditRequest
    # The confirmed rules; empty until rules exist (FR11).
    rules: list[Rule]
    attempts: list[Attempt]
    result: EditResult | None


class RecordedResult(EditResult):
    """Response of `POST /edits`. `run_id` is null when the server records nothing."""

    run_id: str | None
