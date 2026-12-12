"""Provisional Patch contract (S1-08, #11). Not a freeze: #27 has not agreed it."""

import json
from pathlib import Path

import pytest
from pydantic import ValidationError
from tests.server.committed_schema import schema_error_messages, validator_for

from cohendrix.schemas.patch import AddedNote, ChangedNote, Patch

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "tests" / "fixtures" / "contracts"
SCHEMA = ROOT / "src" / "contracts" / "patch.schema.json"

# Schema-valid examples. patch-breaks-c1 is valid JSON and an illegal edit;
# the C1 check, not this schema, rejects it.
VALID = ["patch-valid.json", "patch-breaks-c1.json"]


@pytest.mark.parametrize("filename", VALID)
def test_examples_validate_and_round_trip(filename: str) -> None:
    payload = (FIXTURES / filename).read_text(encoding="utf-8")
    instance = json.loads(payload)
    assert schema_error_messages(validator_for(SCHEMA), instance) == []
    patch = Patch.model_validate(instance)
    assert json.loads(patch.model_dump_json()) == instance


def test_committed_json_schema_matches_model() -> None:
    assert json.loads(SCHEMA.read_text(encoding="utf-8")) == Patch.model_json_schema()


def test_patch_is_one_object_of_note_operations() -> None:
    """Structured-output shape: no union, no extra fields, notes only (ARD 3.4)."""

    schema = Patch.model_json_schema()
    assert schema["type"] == "object"
    assert schema["additionalProperties"] is False
    assert "oneOf" not in schema
    assert "anyOf" not in schema
    assert set(schema["properties"]) == {"region", "added", "removed", "changed"}
    assert set(schema["required"]) == set(schema["properties"])
    assert set(AddedNote.model_fields) == {"id", "track_id", "pitch", "velocity", "start", "end"}
    assert set(ChangedNote.model_fields) == {"note_id", "pitch", "velocity", "start", "end"}
    for name, body in schema["$defs"].items():
        assert body["type"] == "object", name
        assert body["additionalProperties"] is False
        assert set(body["required"]) == set(body["properties"])


def test_invalid_patch_cannot_name_a_tempo_event() -> None:
    payload = (FIXTURES / "patch-invalid-tempo.json").read_text(encoding="utf-8")
    instance = json.loads(payload)
    assert schema_error_messages(validator_for(SCHEMA), instance)
    with pytest.raises(ValidationError, match="Extra inputs are not permitted"):
        Patch.model_validate(instance)


def test_patch_rejects_a_note_that_ends_before_it_starts_and_repeated_ids() -> None:
    data = json.loads((FIXTURES / "patch-valid.json").read_text(encoding="utf-8"))
    data["changed"][0]["end"] = {"numerator": 0, "denominator": 1}
    data["changed"][0]["start"] = {"numerator": 1, "denominator": 1}
    with pytest.raises(ValidationError, match="Note release precedes its onset"):
        Patch.model_validate(data)

    data = json.loads((FIXTURES / "patch-valid.json").read_text(encoding="utf-8"))
    data["removed"].append(data["changed"][0]["note_id"])
    with pytest.raises(ValidationError, match="more than one patch operation"):
        Patch.model_validate(data)
