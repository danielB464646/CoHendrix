"""Run records (FR18): what is recorded, replaying it (NFR9), and the routes on PostgreSQL."""

import json
import os
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID

import pytest
from alembic import command
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, make_url, text

from cohendrix.api.edits import llm_gateways
from cohendrix.api.runs import run_store
from cohendrix.config import Settings, get_settings
from cohendrix.edit import request_edit
from cohendrix.llm import LLMGateway, LLMReply, MockLLMGateway, MockReply
from cohendrix.llm.litellm_gateway import LiteLLMGateway
from cohendrix.main import app
from cohendrix.run_store import RunStore, migration_config
from cohendrix.runs import replay
from cohendrix.schemas.edit import EditRequest
from cohendrix.schemas.run import Attempt, Run

CONTRACTS = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "contracts"
KEY = {"X-Access-Key": "test-key"}


def load(name: str) -> Any:
    return json.loads((CONTRACTS / name).read_text(encoding="utf-8"))


SCORE, VALID, BREAKS_C1 = (
    load(name) for name in ("score-drums.json", "patch-valid.json", "patch-breaks-c1.json")
)
BODY = {"score": SCORE, "region": VALID["region"], "text": "busier"}

good = MockReply(text=json.dumps(VALID))
unreadable = MockReply(text="not JSON")
# Edits a track outside the region of the request.
touches_protected = MockReply(
    text=json.dumps(
        {
            **VALID,
            "added": [
                {
                    **VALID["added"][0],
                    "start": {"numerator": 90, "denominator": 1},
                    "end": {"numerator": 91, "denominator": 1},
                }
            ],
        }
    )
)
down, silent = MockReply(fault="error"), MockReply(fault="timeout")


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("cohendrix.edit.RETRY_WAIT_S", 0)


@pytest.mark.parametrize(
    "replies",
    [
        [good],
        [down, unreadable, touches_protected, down, good],
        [touches_protected] * 4,
        [touches_protected, silent],
        [down] * 8,
    ],
    ids=["first try", "repaired", "blocked", "timeout", "llm down"],
)
def test_replay_gives_the_same_result(replies: list[MockReply]) -> None:
    """NFR9: the same verdicts and the same sketch, without the LLM."""
    request = EditRequest.model_validate(BODY)
    attempts: list[Attempt] = []
    result = request_edit(
        request, MockLLMGateway(replies, timeout_s=0.01), on_attempt=attempts.append
    )
    assert len(attempts) == len(replies)
    run = Run(
        id="1",
        created_at=datetime.now(UTC),
        status="running",
        text=request.text,
        model="mock",
        llm_calls=len(attempts),
        duration_s=None,
        decided_at=None,
        request=request,
        rules=[],
        attempts=attempts,
        result=result,
    )
    # Through JSON, as the database keeps it.
    assert replay(Run.model_validate_json(run.model_dump_json())) == result


def test_the_api_key_never_reaches_the_record(monkeypatch: pytest.MonkeyPatch) -> None:
    """NFR12: not even when the provider repeats it in an error."""

    def fail(**kwargs: Any) -> None:
        raise RuntimeError(f"bad key {kwargs['api_key']}")

    monkeypatch.setattr("litellm.completion", fail)
    attempts: list[Attempt] = []
    request_edit(
        EditRequest.model_validate(BODY),
        LiteLLMGateway(model="gemini/x", api_key="s3cret-key", timeout_s=1),
        on_attempt=attempts.append,
    )
    recorded = "".join(attempt.model_dump_json() for attempt in attempts)
    assert "bad key ***" in recorded
    assert "s3cret-key" not in recorded


# The tests below need PostgreSQL. CI always runs them; see the README for running them here.


@pytest.fixture(scope="session")
def database() -> RunStore:
    address = os.environ.get("TEST_DATABASE_URL")
    if not address:
        if os.environ.get("CI"):
            pytest.fail("CI must set TEST_DATABASE_URL")
        pytest.skip("needs PostgreSQL: set TEST_DATABASE_URL")
    url = make_url(address)
    # Every test empties the table, so never a database somebody works with.
    assert url.database and url.database.endswith("_test")
    with create_engine(url).begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
    return RunStore(url)


@pytest.fixture
def store(database: RunStore) -> RunStore:
    for run in database.list(200):
        assert database.delete(UUID(run.id))
    return database


@pytest.fixture
def client() -> Iterator[TestClient]:
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, access_key=SecretStr(KEY["X-Access-Key"])
    )
    yield TestClient(app, headers=KEY)
    app.dependency_overrides.clear()


def use(store: RunStore | None, *replies: MockReply, gateway: LLMGateway | None = None) -> None:
    llm = gateway or MockLLMGateway(list(replies), timeout_s=0.01)
    app.dependency_overrides[llm_gateways] = lambda: lambda _model: llm
    app.dependency_overrides[run_store] = lambda: store


def test_migrations_match_the_tables(store: RunStore) -> None:
    with create_engine(make_url(os.environ["TEST_DATABASE_URL"])).begin() as connection:
        command.check(migration_config(connection))


def test_a_run_is_recorded_decided_and_deleted(client: TestClient, store: RunStore) -> None:
    use(store, touches_protected, good)
    answer = client.post("/edits", json=BODY).json()
    path = f"/runs/{answer['run_id']}"

    run = client.get(path).json()
    assert (run["status"], run["text"], run["llm_calls"]) == ("ready", "busier", 2)
    assert run["request"]["score"] == SCORE
    assert run["request"]["region"] == VALID["region"]
    assert [attempt["check"]["verdict"] for attempt in run["attempts"]] == ["fail", "pass"]
    assert run["result"] == {key: value for key, value in answer.items() if key != "run_id"}
    recorded = store.get(UUID(answer["run_id"]))
    assert recorded and replay(recorded) == recorded.result

    assert client.post(f"{path}/decision", json={"decision": "accepted"}).status_code == 204
    assert client.post(f"{path}/decision", json={"decision": "rejected"}).status_code == 409
    (line,) = client.get("/runs").json()
    assert line["status"] == "accepted" and line["decided_at"]
    assert "request" not in line

    assert client.delete(path).status_code == 204
    assert client.get(path).status_code == 404
    assert client.delete(path).status_code == 404


@pytest.mark.parametrize(
    ("replies", "status"),
    [
        ([touches_protected], "blocked"),
        ([silent], "failed"),
        ([touches_protected, silent], "failed"),
    ],
)
def test_status_of_a_run_without_an_edit(
    client: TestClient, store: RunStore, replies: list[MockReply], status: str
) -> None:
    use(store, *replies)
    client.post("/edits", json=BODY)
    assert [run.status for run in store.list(10)] == [status]


def test_a_nul_character_from_the_llm_can_be_stored(client: TestClient, store: RunStore) -> None:
    use(store, MockReply(text="\x00"))
    run_id = client.post("/edits", json=BODY).json()["run_id"]
    assert client.get(f"/runs/{run_id}").json()["attempts"][0]["reply"] == "\x00"
    assert client.post("/edits", json={**BODY, "text": "a\x00b"}).status_code == 422


def test_a_crash_leaves_a_failed_run(client: TestClient, store: RunStore) -> None:
    class Broken:
        def complete(self, *args: Any, **kwargs: Any) -> LLMReply:
            raise RuntimeError("bug")

    use(store, gateway=Broken())
    with pytest.raises(RuntimeError):
        client.post("/edits", json=BODY)
    assert [run.status for run in store.list(10)] == ["failed"]


def test_no_llm_call_when_the_database_is_down(client: TestClient) -> None:
    llm = MockLLMGateway([good])
    use(RunStore(make_url("postgresql+psycopg://x:y@127.0.0.1:1/none")), gateway=llm)
    response = client.post("/edits", json=BODY)
    assert response.status_code == 503
    assert "cannot reach its database" in response.json()["detail"]
    assert llm.calls == []


def test_without_recording_edits_work_and_there_is_no_history(client: TestClient) -> None:
    use(None, good)
    answer = client.post("/edits", json=BODY).json()
    assert (answer["outcome"], answer["run_id"]) == ("verified", None)
    assert client.get("/runs").status_code == 404


def test_the_routes_need_the_access_key(client: TestClient) -> None:
    assert client.get("/runs", headers={"X-Access-Key": "wrong"}).status_code == 401
