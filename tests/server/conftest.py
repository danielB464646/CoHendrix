import os
from uuid import UUID

import pytest
from sqlalchemy import create_engine, make_url, text

from cohendrix.run_store import RunStore


@pytest.fixture(autouse=True)
def _never_call_a_real_llm(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests always get the mock LLM and no key, whatever a developer's .env says."""
    monkeypatch.setenv("LLM_PROVIDER", "mock")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    # Nor write to a developer's database.
    monkeypatch.setenv("RECORD_RUNS", "false")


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
