"""Shared Pydantic schemas: Score (S1-07), Patch (S1-08) and Rule (S1-09).

Changes to these schemas need approval from all four stewards (development plan).
Patch and Rule are provisional drafts until the contract workshop (S1-23, #27)
and that approval. Score is provisional too, until the same workshop.
"""

from cohendrix.schemas.patch import Patch
from cohendrix.schemas.rule import Rule
from cohendrix.schemas.score import Score

__all__ = ["Patch", "Rule", "Score"]
