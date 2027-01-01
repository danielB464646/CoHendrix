"""The real gateway: calls the configured model through LiteLLM. Never used in CI."""

import logging
import os
import time
from typing import Any

import httpx

from cohendrix.llm.base import (
    JsonSchema,
    LLMError,
    LLMRefusedError,
    LLMReply,
    LLMTimeoutError,
    Message,
)
from cohendrix.llm.deadline import DeadlineTransport

# Use the model price list bundled with LiteLLM instead of downloading it at import.
os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import litellm
from litellm.exceptions import Timeout as LiteLLMTimeout
from litellm.llms.custom_httpx.http_handler import HTTPHandler

logger = logging.getLogger(__name__)

# Trying these again does not help.
REFUSALS = {
    400: "This model does not accept the request. Choose another model.",
    401: "The API key for this model is missing or wrong.",
    402: "The account of this API key does not have enough credit for this model.",
    403: "The API key may not use this model. Choose another model.",
    404: "This model is not available. Choose another model.",
}

# OpenRouter holds credit for the longest possible answer, so an open limit can
# be refused although the answer itself is short.
OPENROUTER_MAX_TOKENS = 32_000

# Providers differ in the limits their structured output accepts, and some refuse
# the whole request. Our own parser checks every limit anyway.
_LIMITS = {
    *("minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf"),
    *("minLength", "maxLength", "pattern", "minItems", "maxItems", "uniqueItems"),
}


def without_limits(schema: Any) -> Any:
    """The schema with only its structure: fields, types and what is required."""
    if isinstance(schema, dict):
        return {key: without_limits(value) for key, value in schema.items() if key not in _LIMITS}
    if isinstance(schema, list):
        return [without_limits(item) for item in schema]
    return schema


class LiteLLMGateway:
    def __init__(
        self, model: str, api_key: str, timeout_s: float, reasoning_effort: str | None = None
    ) -> None:
        self.model = model
        self._api_key = api_key
        self.timeout_s = timeout_s
        self.reasoning_effort = reasoning_effort

    def __repr__(self) -> str:
        return f"LiteLLMGateway(model={self.model!r}, timeout_s={self.timeout_s})"

    def complete(
        self,
        messages: list[Message],
        *,
        json_schema: JsonSchema | None = None,
        timeout_s: float | None = None,
    ) -> LLMReply:
        timeout = timeout_s if timeout_s is not None else self.timeout_s
        kwargs: dict[str, Any] = {
            "model": self.model,
            "messages": [m.model_dump() for m in messages],
            "timeout": timeout,
        }
        if self.reasoning_effort:
            kwargs["reasoning_effort"] = self.reasoning_effort
        if self._api_key:
            kwargs["api_key"] = self._api_key
        if self.model.startswith("openrouter/"):
            kwargs["max_tokens"] = OPENROUTER_MAX_TOKENS
            if json_schema is not None:
                json_schema = without_limits(json_schema)
        if json_schema is not None:
            kwargs["response_format"] = {
                "type": "json_schema",
                "json_schema": {"name": "reply", "schema": json_schema, "strict": True},
            }

        start = time.perf_counter()
        try:
            with httpx.Client(transport=DeadlineTransport(timeout), timeout=timeout) as client:
                response = litellm.completion(**kwargs, client=HTTPHandler(client=client))
        except LiteLLMTimeout:
            latency = time.perf_counter() - start
            logger.warning("LLM call timed out: model=%s latency_s=%.2f", self.model, latency)
            if latency < timeout * 0.9:
                # The connection failed, not the model: worth another try.
                raise LLMError(f"{self.model} could not be reached") from None
            raise LLMTimeoutError(f"{self.model} did not answer within {timeout} s") from None
        except Exception as exc:
            latency = time.perf_counter() - start
            reason = self._redact(f"{type(exc).__name__}: {exc}")
            logger.warning(
                "LLM call failed: model=%s latency_s=%.2f error=%s", self.model, latency, reason
            )
            # `from None`: the original exception text may contain the key.
            if refusal := REFUSALS.get(getattr(exc, "status_code", 0)):
                raise LLMRefusedError(refusal) from None
            raise LLMError(f"{self.model} failed: {reason}") from None
        latency = time.perf_counter() - start

        text = response.choices[0].message.content or ""
        usage = getattr(response, "usage", None)
        prompt_tokens = getattr(usage, "prompt_tokens", None)
        completion_tokens = getattr(usage, "completion_tokens", None)
        cost: float | None = getattr(usage, "cost", None)  # OpenRouter says what it charged
        if cost is None:
            try:
                cost = float(litellm.completion_cost(completion_response=response))
            except Exception:
                cost = None  # LiteLLM has no price for this model

        logger.info(
            "LLM call: model=%s prompt_tokens=%s completion_tokens=%s latency_s=%.2f cost_usd=%s",
            self.model,
            prompt_tokens,
            completion_tokens,
            latency,
            f"{cost:.6f}" if cost is not None else "unknown",
        )
        return LLMReply(
            text=text,
            model=self.model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            latency_s=latency,
            cost_usd=cost,
        )

    def _redact(self, text: str) -> str:
        return text.replace(self._api_key, "***") if self._api_key else text
