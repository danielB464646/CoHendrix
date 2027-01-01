"""The Rule contract (S1-09, #12)."""

import json
from pathlib import Path

import pytest
from pydantic import ValidationError
from tests.server.committed_schema import schema_error_messages, validator_for

from cohendrix.schemas.rule import (
    KeyRule,
    LockedRegionRule,
    PitchRangeRule,
    RhythmGridRule,
    Rule,
)

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "tests" / "fixtures" / "contracts"
SCHEMA = ROOT / "src" / "contracts" / "rule.schema.json"

EXAMPLES = [
    "rule-locked-region.json",
    "rule-key.json",
    "rule-pitch-range.json",
    "rule-rhythm-grid.json",
]


@pytest.mark.parametrize("filename", EXAMPLES)
def test_examples_validate_and_round_trip(filename: str) -> None:
    payload = (FIXTURES / filename).read_text(encoding="utf-8")
    instance = json.loads(payload)
    assert schema_error_messages(validator_for(SCHEMA), instance) == []
    rule = Rule.model_validate(instance)
    assert json.loads(rule.model_dump_json()) == instance


def test_committed_json_schema_matches_model() -> None:
    assert json.loads(SCHEMA.read_text(encoding="utf-8")) == Rule.model_json_schema()


def test_schema_is_the_four_table_9_types() -> None:
    schema = Rule.model_json_schema()
    assert {item["$ref"].rsplit("/", 1)[-1] for item in schema["oneOf"]} == {
        "LockedRegionRule",
        "KeyRule",
        "PitchRangeRule",
        "RhythmGridRule",
    }
    rhythm = schema["$defs"]["RhythmGridRule"]["properties"]
    assert "tolerance" not in rhythm
    assert set(RhythmGridRule.model_fields) == {"id", "status", "source", "type", "step"}
    assert "track_ids" in LockedRegionRule.model_fields
    assert set(KeyRule.model_fields) == {"id", "status", "source", "type", "name", "pitch_classes"}
    assert "lowest" in PitchRangeRule.model_fields and "highest" in PitchRangeRule.model_fields


def test_rule_rejects_values_outside_table_9() -> None:
    key = json.loads((FIXTURES / "rule-key.json").read_text(encoding="utf-8"))
    key["pitch_classes"] = [0, 0, 4]
    with pytest.raises(ValidationError, match="pitch classes must be unique"):
        Rule.model_validate(key)
    key["pitch_classes"] = [0, 12]
    with pytest.raises(ValidationError):
        Rule.model_validate(key)

    grid = json.loads((FIXTURES / "rule-rhythm-grid.json").read_text(encoding="utf-8"))
    grid["step"] = {"numerator": 0, "denominator": 1}
    with pytest.raises(ValidationError, match="step must be positive"):
        Rule.model_validate(grid)
    grid["tolerance"] = {"numerator": 1, "denominator": 32}
    with pytest.raises(ValidationError, match="Extra inputs are not permitted"):
        Rule.model_validate(grid)

    span = json.loads((FIXTURES / "rule-pitch-range.json").read_text(encoding="utf-8"))
    span["lowest"] = 70
    with pytest.raises(ValidationError, match="lowest pitch is above highest"):
        Rule.model_validate(span)

    region = json.loads((FIXTURES / "rule-locked-region.json").read_text(encoding="utf-8"))
    with pytest.raises(ValidationError):
        Rule.model_validate({**region, "end_bar": 0})
    # Only the producer sets the region, so it is never a suggestion (Table 9).
    for wrong in ({"source": "sketch"}, {"status": "suggested"}):
        with pytest.raises(ValidationError):
            Rule.model_validate({**region, **wrong})
