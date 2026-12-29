"""The models the producer can choose from (FR24, ADR 0008).

To add a model, add one line (NFR14). An id that starts with "openrouter/" uses the
OpenRouter key; the names after it are the ones on https://openrouter.ai/models.
"""

from cohendrix.config import Settings
from cohendrix.schemas.base import ContractModel

OPENROUTER = "openrouter/"


class ModelOption(ContractModel):
    id: str
    name: str
    # Groups the models in the list.
    family: str


class ModelList(ContractModel):
    """Response of `GET /models`. `default` is always one of `models`."""

    default: str
    models: list[ModelOption]


# (id, name, family)
SUPPORTED = (
    ("gemini/gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite", "Gemini (Google key)"),
    ("gemini/gemini-3.8-flash", "Gemini 3.8 Flash", "Gemini (Google key)"),
    ("openrouter/anthropic/claude-opus-5.6", "Claude Opus 5.6", "Claude"),
    ("openrouter/anthropic/claude-sonnet-5.6", "Claude Sonnet 5.6", "Claude"),
    ("openrouter/anthropic/claude-fable-5.2", "Claude Fable 5.2", "Claude"),
    ("openrouter/x-ai/grok-4.7", "Grok 4.7", "Grok"),
    ("openrouter/openai/gpt-6.3-astra", "GPT-6.3 Astra", "GPT"),
    ("openrouter/openai/gpt-6.2-sol-pro", "GPT-6.2 Sol Pro", "GPT"),
    ("openrouter/google/gemini-4-neon", "Gemini 4 Neon", "Gemini (OpenRouter)"),
    ("openrouter/google/gemini-helium", "Gemini Helium", "Gemini (OpenRouter)"),
    ("openrouter/deepseek/deepseek-v4.1-flash", "DeepSeek V4.1 Flash", "Other"),
    ("openrouter/mistralai/mistral-large-4-0", "Mistral Large 4", "Other"),
    ("openrouter/qwen/qwen4-max", "Qwen4 Max", "Other"),
)


def api_key_for(model: str, settings: Settings) -> str:
    key = settings.openrouter_api_key if model.startswith(OPENROUTER) else settings.gemini_api_key
    return key.get_secret_value()


def available_models(settings: Settings) -> ModelList:
    """The default model, and every supported model whose key is set."""
    default = settings.llm_model
    if settings.llm_provider == "mock":
        mock = ModelOption(id=default, name="Mock LLM", family="Test")
        return ModelList(default=default, models=[mock])
    models = [
        ModelOption(id=id_, name=name, family=family)
        for id_, name, family in SUPPORTED
        if id_ == default or api_key_for(id_, settings)
    ]
    if all(model.id != default for model in models):
        models.insert(0, ModelOption(id=default, name=default, family="Default"))
    return ModelList(default=default, models=models)
