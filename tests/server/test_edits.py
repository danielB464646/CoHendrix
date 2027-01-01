"""Edit requests (hackathon goals 3 and 4): the LLM is always the mock."""

import asyncio
import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any, cast

import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from pydantic import SecretStr

from cohendrix.api.edits import create_edit, llm_gateways
from cohendrix.config import Settings, get_settings
from cohendrix.llm import MockLLMGateway, MockReply
from cohendrix.main import app
from cohendrix.midi_import import import_midi
from cohendrix.schemas.edit import EditRequest

CONTRACTS = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "contracts"
KEY = "test-key"


def load(name: str) -> Any:
    return json.loads((CONTRACTS / name).read_text(encoding="utf-8"))


SCORE = load("score-drums.json")
VALID = load("patch-valid.json")
BREAKS_C1 = load("patch-breaks-c1.json")


@pytest.fixture
def client() -> Iterator[TestClient]:
    app.dependency_overrides[get_settings] = lambda: Settings(access_key=SecretStr(KEY))
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("cohendrix.edit.RETRY_WAIT_S", 0)


def use_llm(*replies: MockReply) -> MockLLMGateway:
    gateway = MockLLMGateway(list(replies), timeout_s=0.01)
    app.dependency_overrides[llm_gateways] = lambda: lambda _model: gateway
    return gateway


def reply(patch: Any) -> MockReply:
    return MockReply(text=json.dumps(patch))


def ask(client: TestClient, region: Any = None, key: str = KEY, **fields: Any) -> Any:
    body = {"score": SCORE, "region": region or VALID["region"], "text": "busier", **fields}
    return client.post("/edits", json=body, headers={"X-Access-Key": key})


def test_returns_a_patch_that_passed_the_check(client: TestClient) -> None:
    use_llm(reply(VALID))
    response = ask(client)

    assert response.status_code == 200
    result = response.json()
    assert result["outcome"] == "verified"
    assert result["check"] == {"verdict": "pass", "violations": []}
    assert result["patch"]["removed"] == VALID["removed"]
    assert result["patch"]["changed"] == VALID["changed"]
    assert [note["id"] for note in result["patch"]["added"]] == ["added-1"]
    ids = {note["id"] for note in result["score"]["notes"]}
    assert "added-1" in ids and not ids & set(VALID["removed"])


def test_blocks_a_patch_that_touches_a_protected_bar(client: TestClient) -> None:
    use_llm(reply(BREAKS_C1))
    result = ask(client, region=BREAKS_C1["region"]).json()

    assert result["outcome"] == "abstained"
    assert result["patch"] is None
    assert result["score"] is None
    assert result["reason"] == "The patch touched protected bars, so it was blocked."
    assert result["check"]["verdict"] == "fail"
    assert result["check"]["violations"]


def test_blocks_a_patch_that_widens_its_own_region(client: TestClient) -> None:
    """The check uses the producer's region, not the one the LLM wrote."""
    use_llm(reply(VALID))
    one_track = {**VALID["region"], "track_ids": VALID["region"]["track_ids"][:1]}
    result = ask(client, region=one_track).json()
    assert result["outcome"] == "abstained"
    assert result["check"]["verdict"] == "fail"


def test_our_code_names_added_notes(client: TestClient) -> None:
    """An id the LLM repeats, or takes from the sketch, does no harm."""
    note = {**VALID["added"][0], "id": SCORE["notes"][0]["id"]}
    other = {**note, "pitch": note["pitch"] + 12}
    use_llm(reply({**VALID, "added": [note, other], "removed": [], "changed": []}))
    result = ask(client).json()
    assert result["outcome"] == "verified"
    assert [added["id"] for added in result["patch"]["added"]] == ["added-1", "added-2"]


@pytest.mark.parametrize(
    ("llm_reply", "reason"),
    [
        (MockReply(fault="timeout"), "The LLM did not answer in time. Try again."),
        (MockReply(fault="error"), "The LLM returned an error. Try again."),
        (MockReply(text="Sure! Here is"), "The LLM's reply was not a valid patch."),
        (MockReply(text="[]"), "The LLM's reply was not a valid patch."),
        (MockReply(text='{"added": [1]}'), "The LLM's reply was not a valid patch."),
        (
            reply(load("patch-invalid-tempo.json")),
            "The LLM's reply was not a valid patch.",
        ),
        (
            reply({**VALID, "added": [], "removed": [], "changed": []}),
            "The LLM suggested no change.",
        ),
    ],
)
def test_llm_failures_abstain(client: TestClient, llm_reply: MockReply, reason: str) -> None:
    gateway = use_llm(llm_reply)
    response = ask(client)
    assert response.status_code == 200
    assert response.json()["outcome"] == "abstained"
    assert response.json()["patch"] is None
    assert response.json()["reason"] == reason
    # A refused patch gets 3 repairs (FR17). A failed call is tried longer, and a
    # timeout, which already waited minutes, not at all.
    assert len(gateway.calls) == {"timeout": 1, "error": 8}.get(llm_reply.fault or "", 4)


@pytest.mark.parametrize(
    ("region", "detail"),
    [
        ({"end_bar": 17}, "The region is 17 bars x 2 tracks; one request can change at most"),
        ({"end_bar": 2}, "The region ends at bar 2, but the sketch ends at bar 1"),
        ({"track_ids": ["nope"]}, "The sketch has no track nope"),
    ],
)
def test_bad_region_is_refused_before_the_llm_is_called(
    client: TestClient, region: dict[str, Any], detail: str
) -> None:
    gateway = use_llm(reply(VALID))
    response = ask(client, region={**VALID["region"], **region})
    assert response.status_code == 422
    assert response.json()["detail"].startswith(detail)
    assert gateway.calls == []


def test_blank_request_and_wrong_key_are_refused(client: TestClient) -> None:
    gateway = use_llm(reply(VALID))
    assert ask(client, text="  ").status_code == 422
    assert ask(client, key="wrong").status_code == 401
    assert gateway.calls == []


def test_prompt_separates_editable_from_protected_notes(client: TestClient) -> None:
    gateway = use_llm(reply(VALID))
    drums = next(track["id"] for track in SCORE["tracks"] if track["is_drum"])
    ask(client, region={"track_ids": [drums], "start_bar": 1, "end_bar": 1}, text=" more hats ")

    call = gateway.calls[0]
    prompt = json.loads(call.messages[1].content)
    assert prompt["request"] == "more hats"
    assert prompt["region_start"] == {"numerator": 0, "denominator": 1}
    assert {note["track_id"] for note in prompt["editable_notes"]} == {drums}
    assert drums not in {note["track_id"] for note in prompt["context_notes"]}
    assert len(prompt["editable_notes"]) + len(prompt["context_notes"]) == len(SCORE["notes"])
    assert call.json_schema is not None


def test_abstains_when_the_edit_would_not_survive_export(client: TestClient) -> None:
    """A short note inside a longer one of the same pitch would cut the longer one."""
    long = {
        **VALID["added"][0],
        "start": {"numerator": 2, "denominator": 1},
        "end": {"numerator": 4, "denominator": 1},
    }
    short = {
        **long,
        "start": {"numerator": 5, "denominator": 2},
        "end": {"numerator": 3, "denominator": 1},
    }
    use_llm(reply({**VALID, "added": [long, short], "removed": [], "changed": []}))
    result = ask(client).json()
    assert result["outcome"] == "abstained"
    assert result["reason"] == "The edit cannot be written as MIDI without changing other notes."


def test_export_returns_a_file_that_imports_to_the_same_score(client: TestClient) -> None:
    response = client.post("/exports", json=SCORE, headers={"X-Access-Key": KEY})
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/midi"
    assert import_midi(response.content).model_dump(mode="json") == SCORE
    assert client.post("/exports", json=SCORE).status_code == 401


def test_a_second_edit_does_not_reuse_note_names(client: TestClient) -> None:
    only_adds = {**VALID, "removed": [], "changed": []}
    use_llm(reply(only_adds))
    first = ask(client).json()["score"]
    higher = {**VALID["added"][0], "pitch": VALID["added"][0]["pitch"] + 12}
    use_llm(reply({**only_adds, "added": [higher]}))
    body = {"score": first, "region": VALID["region"], "text": "again"}
    second = client.post("/edits", json=body, headers={"X-Access-Key": KEY}).json()
    assert second["outcome"] == "verified"
    assert [note["id"] for note in second["patch"]["added"]] == ["added-2"]


def test_unreduced_fractions_from_the_llm_are_fine(client: TestClient) -> None:
    note = VALID["added"][0]
    doubled = {
        end: {name: value * 2 for name, value in note[end].items()} for end in ("start", "end")
    }
    use_llm(reply({**VALID, "added": [{**note, **doubled}]}))
    assert ask(client).json()["outcome"] == "verified"


def test_a_refused_patch_is_repaired_with_the_reason(client: TestClient) -> None:
    llm = use_llm(reply({**VALID, "region": {**VALID["region"], "end_bar": 9}}), reply(VALID))
    assert ask(client).json()["outcome"] == "verified"
    assert len(llm.calls) == 2
    repair = llm.calls[1].messages
    assert [message.role for message in repair] == ["system", "user", "assistant", "user"]
    assert repair[-1].content.startswith("That patch was refused.")


def test_abstains_after_three_repairs(client: TestClient) -> None:
    llm = use_llm(reply(BREAKS_C1))
    result = ask(client, region=BREAKS_C1["region"]).json()
    assert result["outcome"] == "abstained"
    assert result["check"]["violations"]
    assert len(llm.calls) == 4


def test_an_overloaded_llm_is_tried_again(client: TestClient) -> None:
    llm = use_llm(MockReply(fault="error"), MockReply(fault="error"), reply(VALID))
    assert ask(client).json()["outcome"] == "verified"
    assert len(llm.calls) == 3


def test_failed_calls_do_not_use_up_repairs(client: TestClient) -> None:
    down, bad = MockReply(fault="error"), MockReply(text="[]")
    llm = use_llm(down, bad, down, bad, down, bad, reply(VALID))
    assert ask(client).json()["outcome"] == "verified"
    assert len(llm.calls) == 7


def test_shorter_drum_hits_are_not_an_edit(client: TestClient) -> None:
    """The producer hears no difference, so it must not be called a ready edit."""
    drums = {track["id"] for track in SCORE["tracks"] if track["is_drum"]}
    hit = next(note for note in SCORE["notes"] if note["track_id"] in drums)
    start = hit["start"]
    shorter = {
        "note_id": hit["id"],
        "pitch": hit["pitch"],
        "velocity": hit["velocity"],
        "start": start,
        "end": {"numerator": start["numerator"] * 64 + 1, "denominator": start["denominator"] * 64},
    }
    region = {"track_ids": [hit["track_id"]], "start_bar": 1, "end_bar": 1}
    patch = {"region": region, "added": [], "removed": [], "changed": [shorter]}
    use_llm(reply(patch))
    result = ask(client, region=region).json()
    assert result["outcome"] == "abstained"
    assert result["reason"] == "The LLM's edit would not be heard."

    use_llm(reply({**patch, "changed": [{**shorter, "velocity": 1}]}))
    assert ask(client, region=region).json()["outcome"] == "verified"


def test_a_cancelled_request_makes_no_further_call(monkeypatch: pytest.MonkeyPatch) -> None:
    """The producer closed the connection while the first call was running."""
    monkeypatch.setattr("cohendrix.api.edits.CANCEL_CHECK_S", 0.01)

    llm = MockLLMGateway([MockReply(text="[]", delay_s=0.3)])

    class ClosedConnection:
        async def is_disconnected(self) -> bool:
            return len(llm.calls) > 0

    request = EditRequest.model_validate(
        {"score": SCORE, "region": VALID["region"], "text": "busier"}
    )
    connection = cast(Request, ClosedConnection())
    result = asyncio.run(
        create_edit(request, connection, Settings(_env_file=None), lambda _: llm, None)
    )

    assert result.outcome == "abstained"
    assert result.reason == "The request was cancelled."
    assert len(llm.calls) == 1
