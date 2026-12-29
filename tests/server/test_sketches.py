import json
from collections.abc import Iterator
from io import BytesIO
from pathlib import Path
from typing import Any

import mido
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from cohendrix.config import Settings, get_settings
from cohendrix.main import app

ROOT = Path(__file__).resolve().parents[2]
MIDI = ROOT / "tests" / "server" / "fixtures" / "midi"
CONTRACTS = ROOT / "tests" / "fixtures" / "contracts"
KEY = "test-key"


def use_settings(**values: Any) -> None:
    settings = Settings(access_key=SecretStr(KEY), **values)
    app.dependency_overrides[get_settings] = lambda: settings


@pytest.fixture
def client() -> Iterator[TestClient]:
    use_settings()
    yield TestClient(app)
    app.dependency_overrides.clear()


def upload(client: TestClient, data: bytes, key: str | None = KEY, name: str = "sketch.mid") -> Any:
    headers = {} if key is None else {"X-Access-Key": key}
    return client.post("/sketches", files={"file": (name, data, "audio/midi")}, headers=headers)


@pytest.mark.parametrize(
    ("midi_file", "contract"),
    [("drums.mid", "score-drums.json"), ("crossing-bar.mid", "score-crossing-bar.json")],
)
def test_upload_returns_the_score(client: TestClient, midi_file: str, contract: str) -> None:
    response = upload(client, (MIDI / midi_file).read_bytes())

    assert response.status_code == 200
    assert response.json() == json.loads((CONTRACTS / contract).read_text(encoding="utf-8"))


def test_upload_says_when_it_closed_unfinished_notes(client: TestClient) -> None:
    midi = mido.MidiFile(type=0)
    midi.add_track().append(mido.Message("note_on", note=60))
    data = BytesIO()
    midi.save(file=data)

    response = client.post(
        "/sketches",
        files={"file": ("sketch.mid", data.getvalue(), "audio/midi")},
        headers={"X-Access-Key": KEY, "Origin": "http://localhost:5173"},
    )

    assert response.status_code == 200
    assert response.headers["x-import-notice"].startswith("1 note has no end in the file.")
    # Without this the browser hides the header from the client.
    assert response.headers["access-control-expose-headers"] == "X-Import-Notice"


def test_upload_of_a_complete_file_has_no_notice(client: TestClient) -> None:
    response = upload(client, (MIDI / "drums.mid").read_bytes())
    assert "x-import-notice" not in response.headers


def test_file_name_does_not_matter(client: TestClient) -> None:
    response = upload(client, (MIDI / "drums.mid").read_bytes(), name="export.MIDI")
    assert response.status_code == 200


def test_not_a_midi_file_gives_the_reason(client: TestClient) -> None:
    response = upload(client, b"hello, not midi", name="notes.txt")
    assert response.status_code == 422
    assert response.json() == {
        "detail": "Not a Standard MIDI File (missing or truncated MThd header)"
    }


def test_time_signature_change_is_rejected(client: TestClient) -> None:
    midi = mido.MidiFile(type=1, ticks_per_beat=480)
    midi.add_track("Conductor").extend(
        [
            mido.MetaMessage("time_signature", numerator=4, denominator=4),
            mido.MetaMessage("time_signature", numerator=3, denominator=4, time=1920),
        ]
    )
    midi.add_track("Piano").extend(
        [
            mido.Message("note_on", note=60, velocity=80),
            mido.Message("note_off", note=60, time=480),
        ]
    )

    output = BytesIO()
    midi.save(file=output)

    response = upload(client, output.getvalue())

    assert response.status_code == 422
    assert response.json() == {"detail": "MIDI time signature changes are unsupported"}


def test_upload_over_the_size_limit_is_refused(client: TestClient) -> None:
    use_settings(max_upload_bytes=100)
    response = upload(client, (MIDI / "drums.mid").read_bytes() + b"\0" * 100)
    assert response.status_code == 413
    assert isinstance(response.json()["detail"], str)


@pytest.mark.parametrize("key", [None, "", "wrong-key"])
def test_missing_or_wrong_key_is_refused(client: TestClient, key: str | None) -> None:
    response = upload(client, (MIDI / "drums.mid").read_bytes(), key=key)
    assert response.status_code == 401
    assert response.json() == {"detail": "Missing or invalid access key"}


def test_server_without_a_key_refuses_uploads(client: TestClient) -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(access_key=SecretStr(""))
    response = upload(client, (MIDI / "drums.mid").read_bytes(), key="")
    assert response.status_code == 503
    assert "ACCESS_KEY" in response.json()["detail"]


def test_health_needs_no_key(client: TestClient) -> None:
    assert client.get("/health").status_code == 200


def test_cors_allows_the_dev_client_and_the_key_header(client: TestClient) -> None:
    response = client.options(
        "/sketches",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "x-access-key",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "x-access-key" in response.headers["access-control-allow-headers"].lower()
