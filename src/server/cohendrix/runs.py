"""Record an edit request, and run a recorded one again without the LLM."""

import logging
import time
from collections.abc import Callable

from cohendrix.edit import check_region, request_edit
from cohendrix.llm import (
    JsonSchema,
    LLMError,
    LLMGateway,
    LLMRefusedError,
    LLMReply,
    LLMTimeoutError,
    Message,
)
from cohendrix.run_store import RunStore, RunStoreError
from cohendrix.schemas.edit import EditRequest, EditResult
from cohendrix.schemas.run import Attempt, RecordedResult, Run, RunStatus

logger = logging.getLogger(__name__)

_ERRORS = {"error": LLMError, "timeout": LLMTimeoutError, "refused": LLMRefusedError}


def recorded_edit(
    request: EditRequest,
    gateway: LLMGateway,
    model: str,
    store: RunStore | None,
    cancelled: Callable[[], bool] = lambda: False,
) -> RecordedResult:
    """`request_edit` with a run record, if there is a store.

    The record is opened before the first LLM call, so a database that is down
    raises `RunStoreError` before any money is spent. Raises `RegionError`.
    """
    check_region(request.score, request.region)
    run_id = store.start(request, model) if store else None
    attempts: list[Attempt] = []
    result: EditResult | None = None
    start = time.perf_counter()
    try:
        result = request_edit(request, gateway, cancelled, attempts.append)
    finally:
        if store and run_id:
            status = "cancelled" if cancelled() else _status(result, attempts)
            try:
                store.finish(run_id, status, attempts, result, time.perf_counter() - start)
            except RunStoreError:
                # The producer still gets the edit that was paid for.
                logger.error("Run %s could not be completed in the database", run_id)
                run_id = None
    return RecordedResult(**dict(result), run_id=run_id)


def _status(result: EditResult | None, attempts: list[Attempt]) -> RunStatus:
    if result is not None and result.outcome == "verified":
        return "ready"
    if result is not None and attempts and attempts[-1].reply is not None:
        return "blocked"
    return "failed"


class _StoredReplies:
    """Plays the replies and errors of a run record in place of the LLM."""

    def __init__(self, attempts: list[Attempt]) -> None:
        self._left = list(attempts)

    def used_up(self) -> bool:
        return not self._left

    def complete(
        self,
        messages: list[Message],
        *,
        json_schema: JsonSchema | None = None,
        timeout_s: float | None = None,
    ) -> LLMReply:
        attempt = self._left.pop(0)
        if attempt.error:
            raise _ERRORS[attempt.error](attempt.error_detail)
        return LLMReply(
            text=attempt.reply or "", model=attempt.model or "", latency_s=attempt.latency_s
        )


def replay(run: Run) -> EditResult:
    """Process the stored LLM replies again: the same verdicts and the same sketch (NFR9)."""
    stored = _StoredReplies(run.attempts)
    return request_edit(run.request, stored, cancelled=stored.used_up, wait=lambda _: None)
