"""Shared Pydantic schemas: Score (S1-07), Patch (S1-08) and Rule (S1-09).

They are frozen: see `docs/architecture/contracts.md`. A change needs approval from
all four stewards (development plan).
"""

from cohendrix.schemas.patch import Patch
from cohendrix.schemas.rule import Rule
from cohendrix.schemas.score import Score

__all__ = ["Patch", "Rule", "Score"]
