"""The whole path in CI (ARD 5.2): upload, edit, C1, decision, export, run record.

Everything here is the real server. Only the LLM is the mock, playing replies from a folder.
"""

import json
import random
from collections.abc import Callable
from fractions import Fraction
from pathlib import Path
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from cohendrix.config import Settings, get_settings
from cohendrix.main import app
from cohendrix.run_store import RunStore
from cohendrix.runs import replay

MIDI = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "midi"
KEY = {"X-Access-Key": "test-key"}

# A test file, the track to edit, and the bars that may change.
EDITS = [
    ("four-tracks.mid", "Bass", 3, 4),
    ("four-tracks.mid", "Drums", 1, 8),
    ("type-0.mid", "Loop (ch. 1)", 2, 3),
    ("overlapping-notes.mid", "Keys", 2, 2),
    ("crossing-bar.mid", "Pad", 1, 2),
    ("crossing-bar.mid", "Arp", 6, 6),
]

Json = dict[str, Any]


@pytest.fixture
def replies(tmp_path: Path) -> Callable[..., None]:
    """Sets what the mock LLM answers, in order; it repeats the last one."""

    def write(*patches: Json) -> None:
        for file in tmp_path.glob("*.json"):
            file.unlink()
        for number, patch in enumerate(patches):
            text = json.dumps({"text": json.dumps(patch)})
            (tmp_path / f"{number}.json").write_text(text, encoding="utf-8")

    return write


@pytest.fixture
def client(tmp_path: Path) -> Any:
    """A server that records nothing; `recording` turns the records on."""
    settings = Settings(
        _env_file=None,
        access_key=SecretStr(KEY["X-Access-Key"]),
        llm_provider="mock",
        llm_mock_replies_dir=tmp_path,
    )
    app.dependency_overrides[get_settings] = lambda: settings
    yield TestClient(app, headers=KEY)
    app.dependency_overrides.clear()


@pytest.fixture
def recording(client: TestClient, store: RunStore) -> TestClient:
    url = store.url
    settings = app.dependency_overrides[get_settings]().model_copy(
        update={
            "record_runs": True,
            "postgres_host": url.host,
            "postgres_port": url.port,
            "postgres_db": url.database,
            "postgres_user": url.username,
            "postgres_password": SecretStr(str(url.password)),
        }
    )
    app.dependency_overrides[get_settings] = lambda: settings
    return client


def upload(client: TestClient, data: bytes) -> Json:
    response = client.post("/sketches", files={"file": ("sketch.mid", data, "audio/midi")})
    assert response.status_code == 200, response.text
    score: Json = response.json()
    return score


def export(client: TestClient, score: Json) -> bytes:
    response = client.post("/exports", json=score)
    assert response.status_code == 200, response.text
    return response.content


def time(value: Json) -> Fraction:
    return Fraction(value["numerator"], value["denominator"])


def as_json(value: Fraction) -> Json:
    return {"numerator": value.numerator, "denominator": value.denominator}


def region_of(score: Json, track: str, start_bar: int, end_bar: int) -> Json:
    (track_id,) = [item["id"] for item in score["tracks"] if item["name"] == track]
    return {"track_ids": [track_id], "start_bar": start_bar, "end_bar": end_bar}


def borders(score: Json, region: Json) -> tuple[Fraction, Fraction]:
    meter = score["time_signature"]
    bar = Fraction(4 * meter["numerator"], meter["denominator"])
    return (region["start_bar"] - 1) * bar, region["end_bar"] * bar


def split(score: Json, region: Json) -> tuple[list[Json], list[Json]]:
    """The notes that may change, and the protected ones. Written without our C1 code."""
    start, end = borders(score, region)
    free: list[Json] = []
    protected: list[Json] = []
    for note in score["notes"]:
        inside = start <= time(note["start"]) and time(note["end"]) <= end
        (free if inside and note["track_id"] in region["track_ids"] else protected).append(note)
    return free, protected


def sound(notes: list[Json]) -> list[Any]:
    """What is heard, without ids: a file read again names its notes anew."""
    return sorted(
        (n["track_id"], time(n["start"]), time(n["end"]), n["pitch"], n["velocity"]) for n in notes
    )


def everything_else(score: Json) -> Any:
    """Tempo, pedal, instruments and every other event that is not a note.

    Without the end-of-track marks: one moves when an edit adds a later last note.
    """
    events = [
        (e["source_track"], time(e["time"]), e["type"], e["message_hex"])
        for e in score["midi_events"]
        if e["type"] != "end_of_track"
    ]
    tempo = [(time(e["time"]), e["microseconds_per_quarter"]) for e in score["tempo_events"]]
    return sorted(events), tempo, score["tracks"], score["time_signature"], score["bar_count"]


def good_patch(score: Json, region: Json) -> Json:
    """Removes one note of the region, changes one, and adds one."""
    free, _ = split(score, region)
    start, _ = borders(score, region)
    change = free[-1]
    return {
        "region": region,
        "removed": [free[0]["id"]] if len(free) > 1 else [],
        "changed": [
            {
                "note_id": change["id"],
                "pitch": change["pitch"],
                "velocity": 33,
                "start": change["start"],
                "end": change["end"],
            }
        ],
        "added": [
            {
                "id": "new",
                "track_id": region["track_ids"][0],
                "pitch": 100,
                "velocity": 77,
                "start": as_json(start + Fraction(1, 3)),
                "end": as_json(start + Fraction(2, 3)),
            }
        ],
    }


def leaking_patch(score: Json, region: Json) -> Json:
    """A good patch that also removes one protected note."""
    _, protected = split(score, region)
    patch = good_patch(score, region)
    return {**patch, "removed": [*patch["removed"], protected[0]["id"]]}


@pytest.mark.parametrize(("name", "track", "start_bar", "end_bar"), EDITS)
def test_upload_edit_accept_export(
    recording: TestClient,
    store: RunStore,
    replies: Callable[..., None],
    name: str,
    track: str,
    start_bar: int,
    end_bar: int,
) -> None:
    """The first answer touches a protected bar and is repaired; the second is accepted."""
    score = upload(recording, (MIDI / name).read_bytes())
    region = region_of(score, track, start_bar, end_bar)
    good = good_patch(score, region)
    replies(leaking_patch(score, region), good)

    body = {"score": score, "region": region, "text": "make it busier"}
    answer = recording.post("/edits", json=body).json()
    assert (answer["outcome"], answer["check"]["verdict"]) == ("verified", "pass")
    decision = recording.post(f"/runs/{answer['run_id']}/decision", json={"decision": "accepted"})
    assert decision.status_code == 204

    # What the producer opens in the DAW.
    exported = upload(recording, export(recording, answer["score"]))
    free, protected = split(score, region)
    touched = {*good["removed"], *(change["note_id"] for change in good["changed"])}
    kept = [note for note in free if note["id"] not in touched]
    changed = [{**change, "track_id": region["track_ids"][0]} for change in good["changed"]]
    assert sound(exported["notes"]) == sound([*protected, *kept, *changed, *good["added"]])
    assert everything_else(exported) == everything_else(score)

    run = store.get(UUID(answer["run_id"]))
    assert run and run.status == "accepted" and run.decided_at
    assert run.request.model_dump(mode="json")["score"] == score
    assert [a.check.verdict for a in run.attempts if a.check] == ["fail", "pass"]
    assert replay(run) == run.result


def test_an_edit_that_keeps_leaking_changes_nothing(
    recording: TestClient, store: RunStore, replies: Callable[..., None]
) -> None:
    original = (MIDI / "four-tracks.mid").read_bytes()
    score = upload(recording, original)
    region = region_of(score, "Bass", 3, 4)
    replies(leaking_patch(score, region))

    body = {"score": score, "region": region, "text": "make it busier"}
    answer = recording.post("/edits", json=body).json()
    assert (answer["outcome"], answer["patch"], answer["score"]) == ("abstained", None, None)
    assert answer["check"]["violations"] and "protected" in answer["reason"]
    assert upload(recording, export(recording, score)) == score

    run = store.get(UUID(answer["run_id"]))
    assert run and (run.status, run.llm_calls) == ("blocked", 4)
    decision = recording.post(f"/runs/{run.id}/decision", json={"decision": "accepted"})
    assert decision.status_code == 409


def random_patch(rng: random.Random, score: Json, region: Json) -> Json:
    """Like a careless LLM: about half of these touch something protected."""
    free, protected = split(score, region)
    start, end = borders(score, region)
    careless = rng.random() < 0.5
    pool = [*free, *protected] if careless else free
    names = [n["id"] for n in rng.sample(pool, min(len(pool), rng.randint(1, 4)))]
    cut = rng.randint(0, len(names))
    spill = 2 if careless else 0

    def when() -> Json:
        steps = int((end - start) * 12)
        first = rng.randint(-spill * 12, steps - 1 + spill * 12)
        last = rng.randint(first + 1, max(first + 1, steps + spill * 12))
        low = max(start + Fraction(first, 12), Fraction(0))
        return {"start": as_json(low), "end": as_json(max(start + Fraction(last, 12), low + 1))}

    def note() -> Json:
        times = when()
        if not careless and time(times["end"]) > end:
            times = {"start": as_json(end - 1), "end": as_json(end)}
        return {"pitch": rng.randint(30, 90), "velocity": rng.randint(1, 127), **times}

    tracks = [t["id"] for t in score["tracks"]] if careless else region["track_ids"]
    return {
        "region": region,
        "removed": names[:cut],
        "changed": [{"note_id": name, **note()} for name in names[cut:]],
        "added": [
            {"id": f"new-{i}", "track_id": rng.choice(tracks), **note()}
            for i in range(rng.randint(0, 3))
        ],
    }


@pytest.mark.parametrize(("name", "track", "start_bar", "end_bar"), EDITS)
def test_protected_bars_are_identical_in_every_mock_run(
    client: TestClient,
    replies: Callable[..., None],
    name: str,
    track: str,
    start_bar: int,
    end_bar: int,
) -> None:
    """The promise of the Alpha: whatever the LLM answers, the exported file keeps them."""
    score = upload(client, (MIDI / name).read_bytes())
    region = region_of(score, track, start_bar, end_bar)
    _, protected = split(score, region)
    rng = random.Random(f"{name} {track}")
    outcomes = []
    for _ in range(25):
        replies(random_patch(rng, score, region))
        body = {"score": score, "region": region, "text": "surprise me"}
        answer = client.post("/edits", json=body).json()
        outcomes.append(answer["outcome"])
        exported = upload(client, export(client, answer["score"] or score))
        assert sound(split(exported, region)[1]) == sound(protected)
        assert everything_else(exported) == everything_else(score)
    # Otherwise this test would prove nothing.
    assert {"verified", "abstained"} == set(outcomes)


@pytest.mark.parametrize(
    ("name", "reason"),
    [("meter-change.mid", "time signature changes"), ("not-midi.mid", "Not a Standard MIDI File")],
)
def test_a_file_we_cannot_edit_is_refused(client: TestClient, name: str, reason: str) -> None:
    file = {"file": (name, (MIDI / name).read_bytes(), "audio/midi")}
    response = client.post("/sketches", files=file)
    assert response.status_code == 422
    assert reason in response.json()["detail"]
