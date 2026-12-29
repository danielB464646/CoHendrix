"""Deployment access key check (NFR17)."""

import secrets
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status

from cohendrix.config import Settings, get_settings

ACCESS_KEY_HEADER = "X-Access-Key"


def require_access_key(
    settings: Annotated[Settings, Depends(get_settings)],
    x_access_key: Annotated[str | None, Header()] = None,
) -> None:
    """Refuse the request unless it carries this deployment's access key."""
    expected = settings.access_key.get_secret_value()
    if not expected:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "The server has no access key configured (set ACCESS_KEY)",
        )
    if x_access_key is None or not secrets.compare_digest(x_access_key.encode(), expected.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing or invalid access key")
