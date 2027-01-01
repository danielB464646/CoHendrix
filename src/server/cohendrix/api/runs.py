"""Run records: the history of edit requests, and the producer's decisions (FR18)."""

from functools import lru_cache
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import URL

from cohendrix.api.auth import require_access_key
from cohendrix.config import Settings, get_settings
from cohendrix.run_store import RunStore
from cohendrix.schemas.base import ContractModel
from cohendrix.schemas.run import Decision, Run, RunSummary

router = APIRouter(prefix="/runs", dependencies=[Depends(require_access_key)])


@lru_cache
def _store(url: URL) -> RunStore:
    return RunStore(url)


def run_store(settings: Annotated[Settings, Depends(get_settings)]) -> RunStore | None:
    """The store, or `None` when this server does not record runs."""
    return _store(settings.database_url) if settings.record_runs else None


def _required(store: Annotated[RunStore | None, Depends(run_store)]) -> RunStore:
    if store is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, "This server does not record runs (set RECORD_RUNS=true)"
        )
    return store


Store = Annotated[RunStore, Depends(_required)]
NOT_FOUND = HTTPException(status.HTTP_404_NOT_FOUND, "There is no run with this id")


class DecisionRequest(ContractModel):
    decision: Decision


@router.get("")
def list_runs(store: Store, limit: Annotated[int, Query(ge=1, le=200)] = 50) -> list[RunSummary]:
    """The latest runs, newest first, without their sketches."""
    return store.list(limit)


@router.get("/{run_id}")
def get_run(run_id: UUID, store: Store) -> Run:
    if run := store.get(run_id):
        return run
    raise NOT_FOUND


@router.post("/{run_id}/decision", status_code=status.HTTP_204_NO_CONTENT)
def decide_run(run_id: UUID, body: DecisionRequest, store: Store) -> None:
    """Record that the producer accepted or rejected the edit."""
    if not store.decide(run_id, body.decision):
        raise HTTPException(status.HTTP_409_CONFLICT, "This run is not waiting for a decision")


@router.delete("/{run_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_run(run_id: UUID, store: Store) -> None:
    """Delete the record, with the sketch in it (NFR11)."""
    if not store.delete(run_id):
        raise NOT_FOUND
