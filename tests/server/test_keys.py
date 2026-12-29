"""The key shown above the grid."""

import json
from collections.abc import Sequence
from pathlib import Path

import mido
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from tests.server.test_midi_import import midi_bytes

from cohendrix.config import Settings, get_settings
from cohendrix.keys import MAJOR_NAMES, MINOR_NAMES, estimate_key
from cohendrix.main import app
from cohendrix.midi_import import import_midi
from cohendrix.schemas.score import Score

CONTRACTS = Path(__file__).resolve().parents[1] / "fixtures" / "contracts"
DEMO = Path(__file__).resolve().parents[2] / "deliverables/2026-12-29-hackathon-goals"
# (semitones above the tonic, beats): a scale that rests on the tonic chord.
MAJOR = [(0, 4), (2, 1), (4, 2), (5, 1), (7, 3), (9, 1), (11, 1)]
MINOR = [(0, 4), (2, 1), (3, 2), (5, 1), (7, 3), (8, 1), (11, 1)]


def sketch(notes: Sequence[tuple[int, int]], drums: Sequence[tuple[int, int]] = ()) -> Score:
    """Notes as (pitch, beats), one after the other."""
    midi = mido.MidiFile(type=1, ticks_per_beat=480)
    for channel, part in ((0, notes), (9, drums)):
        track = midi.add_track(f"Part {channel}")
        for pitch, beats in part:
            track.append(mido.Message("note_on", channel=channel, note=pitch, velocity=90))
            track.append(
                mido.Message("note_off", channel=channel, note=pitch, time=round(beats * 480))
            )
    return import_midi(midi_bytes(midi))


@pytest.mark.parametrize("tonic", range(12))
@pytest.mark.parametrize("scale", [MAJOR, MINOR])
def test_finds_every_key(scale: list[tuple[int, int]], tonic: int) -> None:
    name = f"{MAJOR_NAMES[tonic]} major" if scale is MAJOR else f"{MINOR_NAMES[tonic]} minor"
    estimate = estimate_key(sketch([(48 + tonic + step, beats) for step, beats in scale]))
    assert estimate.clear
    assert estimate.keys == [name]


def test_drums_do_not_count() -> None:
    notes = [(60 + step, beats) for step, beats in MAJOR]
    drums = [(42, 40), (37, 40), (44, 40)]
    assert estimate_key(sketch(notes, drums)) == estimate_key(sketch(notes))


def test_shows_the_three_closest_keys_when_it_is_not_clear() -> None:
    # C major and A minor share all of these notes, and neither tonic stands out.
    estimate = estimate_key(sketch([(60, 3), (64, 3), (57, 3), (62, 1), (65, 1), (67, 2)]))
    assert not estimate.clear
    assert len(estimate.keys) == 3
    assert {"C major", "A minor"} <= set(estimate.keys)


@pytest.mark.parametrize(
    "notes",
    [[], [(60, 4), (67, 4)], [(60 + step, 1) for step in range(12)]],
    ids=["no notes", "two notes", "all notes equally long"],
)
def test_names_no_key_without_enough_to_go_on(notes: list[tuple[int, int]]) -> None:
    estimate = estimate_key(sketch(notes, drums=[(36, 1)]))
    assert estimate.keys == []
    assert not estimate.clear


def test_the_demo_sketch_is_in_c_major() -> None:
    estimate = estimate_key(import_midi((DEMO / "demo-sketch.mid").read_bytes()))
    assert estimate.keys == ["C major"]


def test_the_route_needs_the_access_key_and_a_score() -> None:
    score = json.loads((CONTRACTS / "score-drums.json").read_text(encoding="utf-8"))
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, access_key=SecretStr("k")
    )
    try:
        client = TestClient(app)
        assert client.post("/keys", json=score).status_code == 401
        headers = {"X-Access-Key": "k"}
        assert client.post("/keys", json={}, headers=headers).status_code == 422
        answer = client.post("/keys", json=score, headers=headers)
        assert answer.status_code == 200
        assert set(answer.json()) == {"clear", "keys"}
    finally:
        app.dependency_overrides.clear()
