"""Validate examples against a committed JSON Schema file (S1-10)."""

import json
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator


def validator_for(path: Path) -> Draft202012Validator:
    schema = json.loads(path.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(schema)
    return Draft202012Validator(schema)


def schema_error_messages(validator: Draft202012Validator, instance: Any) -> list[str]:
    return [error.message for error in validator.iter_errors(instance)]
