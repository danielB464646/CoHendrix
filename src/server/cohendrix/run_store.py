"""Run records in PostgreSQL (FR18). The tables are made by `cohendrix.migrations`."""

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from threading import Lock
from typing import Any
from uuid import UUID, uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import (
    JSON,
    URL,
    Column,
    Connection,
    DateTime,
    Float,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    Uuid,
    create_engine,
    delete,
    insert,
    select,
    update,
)
from sqlalchemy.exc import SQLAlchemyError

from cohendrix.schemas.edit import EditRequest, EditResult
from cohendrix.schemas.run import Attempt, Decision, Run, RunStatus, RunSummary

logger = logging.getLogger(__name__)

metadata = MetaData()

# JSON and not JSONB: a track name or an LLM reply may hold a NUL character, which
# JSONB refuses.
runs = Table(
    "runs",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column("created_at", DateTime(timezone=True), nullable=False, index=True),
    Column("status", String(20), nullable=False),
    Column("text", Text, nullable=False),
    Column("model", String(200), nullable=False),
    Column("llm_calls", Integer, nullable=False),
    Column("duration_s", Float),
    Column("decided_at", DateTime(timezone=True)),
    Column("request", JSON, nullable=False),
    Column("rules", JSON, nullable=False),
    Column("attempts", JSON, nullable=False),
    Column("result", JSON(none_as_null=True)),
)

_SUMMARY = [runs.c[name] for name in RunSummary.model_fields]


class RunStoreError(Exception):
    """The database could not be used. The message is for the producer."""


def migration_config(connection: Connection | None = None) -> Config:
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).parent / "migrations"))
    config.attributes["connection"] = connection
    return config


class RunStore:
    def __init__(self, url: URL) -> None:
        self.url = url
        self._engine = create_engine(
            url, pool_pre_ping=True, connect_args={"connect_timeout": 5}, hide_parameters=True
        )
        self._migrated = False
        self._lock = Lock()

    def prepare(self) -> None:
        """Create or update the tables, once. Raises `RunStoreError`."""
        with self._connection():
            pass

    @contextmanager
    def _connection(self) -> Iterator[Connection]:
        try:
            with self._lock:
                if not self._migrated:
                    with self._engine.begin() as connection:
                        command.upgrade(migration_config(connection), "head")
                    self._migrated = True
            with self._engine.begin() as connection:
                yield connection
        except SQLAlchemyError as error:
            logger.error("Run records: %s", error)
            raise RunStoreError(
                "The server cannot reach its database, so the request cannot be recorded. "
                "Nothing was changed."
            ) from None

    def start(self, request: EditRequest, model: str) -> str:
        """Open a record for a request that is about to run, and return its id."""
        run_id = uuid4()
        with self._connection() as connection:
            connection.execute(
                insert(runs).values(
                    id=run_id,
                    created_at=datetime.now(UTC),
                    status="running",
                    text=request.text,
                    model=model,
                    llm_calls=0,
                    request=request.model_dump(mode="json"),
                    rules=[],
                    attempts=[],
                )
            )
        return str(run_id)

    def finish(
        self,
        run_id: str,
        status: RunStatus,
        attempts: list[Attempt],
        result: EditResult | None,
        duration_s: float,
    ) -> None:
        with self._connection() as connection:
            connection.execute(
                update(runs)
                .where(runs.c.id == UUID(run_id))
                .values(
                    status=status,
                    llm_calls=len(attempts),
                    attempts=[attempt.model_dump(mode="json") for attempt in attempts],
                    result=result.model_dump(mode="json") if result else None,
                    duration_s=duration_s,
                )
            )

    def decide(self, run_id: UUID, decision: Decision) -> bool:
        """Record the producer's decision. False if this run is not waiting for one."""
        with self._connection() as connection:
            changed = connection.execute(
                update(runs)
                .where(runs.c.id == run_id, runs.c.status == "ready")
                .values(status=decision, decided_at=datetime.now(UTC))
            )
            return changed.rowcount == 1

    def list(self, limit: int) -> list[RunSummary]:
        """The latest runs, newest first."""
        query = select(*_SUMMARY).order_by(runs.c.created_at.desc()).limit(limit)
        with self._connection() as connection:
            rows = connection.execute(query).mappings().all()
        return [RunSummary.model_validate(_fields(row)) for row in rows]

    def get(self, run_id: UUID) -> Run | None:
        with self._connection() as connection:
            row = connection.execute(select(runs).where(runs.c.id == run_id)).mappings().first()
        return Run.model_validate(_fields(row)) if row else None

    def delete(self, run_id: UUID) -> bool:
        """Delete a run with its sketch. False if there is none."""
        with self._connection() as connection:
            return connection.execute(delete(runs).where(runs.c.id == run_id)).rowcount == 1


def _fields(row: Any) -> dict[str, Any]:
    return {**row, "id": str(row["id"])}
