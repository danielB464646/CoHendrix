"""LLM gateway: the one way the server talks to an LLM (S1-05).

Use `get_llm_gateway(settings)`; it returns the mock unless `LLM_PROVIDER=litellm`.
"""

from threading import Thread

from cohendrix.config import Settings
from cohendrix.llm.base import (
    JsonSchema,
    LLMError,
    LLMGateway,
    LLMRefusedError,
    LLMReply,
    LLMTimeoutError,
    Message,
)
from cohendrix.llm.mock import MockLLMGateway, MockReply

__all__ = [
    "JsonSchema",
    "LLMError",
    "LLMGateway",
    "LLMRefusedError",
    "LLMReply",
    "LLMTimeoutError",
    "Message",
    "MockLLMGateway",
    "MockReply",
    "get_llm_gateway",
    "warm_up",
]


def get_llm_gateway(settings: Settings, model: str | None = None) -> LLMGateway:
    """The gateway for `model`, or for the default model in the settings."""
    if settings.llm_provider == "litellm":
        # Imported here: LiteLLM is slow to import and the mock does not need it.
        from cohendrix.llm.litellm_gateway import LiteLLMGateway
        from cohendrix.llm.models import api_key_for

        model = model or settings.llm_model
        return LiteLLMGateway(
            model=model,
            api_key=api_key_for(model, settings),
            timeout_s=settings.llm_timeout_s,
            reasoning_effort=settings.llm_reasoning_effort,
        )
    if settings.llm_mock_replies_dir is not None:
        return MockLLMGateway.from_dir(settings.llm_mock_replies_dir, settings.llm_timeout_s)
    return MockLLMGateway([], timeout_s=settings.llm_timeout_s)


def warm_up(settings: Settings) -> None:
    """Import LiteLLM in the background, so the first request does not wait for it."""
    if settings.llm_provider == "litellm":
        Thread(target=get_llm_gateway, args=(settings,), daemon=True).start()
