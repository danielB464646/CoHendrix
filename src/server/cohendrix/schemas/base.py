"""Shared settings for the provisional Patch and Rule contracts."""

from pydantic import BaseModel, ConfigDict


class ContractModel(BaseModel):
    """Strict contract model: unknown fields are rejected, and values are not coerced."""

    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)
