"""The model list and the choice of a model (FR24)."""

import json
from pathlib import Path
from typing import Any

import litellm
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from cohendrix.api.edits import llm_gateways
from cohendrix.config import Settings, get_settings
from cohendrix.llm import LLMRefusedError, Message, MockLLMGateway, MockReply, get_llm_gateway
from cohendrix.llm.litellm_gateway import LiteLLMGateway, without_limits
from cohendrix.llm.models import SUPPORTED, available_models
from cohendrix.main import app
from cohendrix.schemas.patch import Patch

CONTRACTS = Path(__file__).resolve().parents[1] / "fixtures" / "contracts"
SCORE = json.loads((CONTRACTS / "score-drums.json").read_text(encoding="utf-8"))
VALID = json.loads((CONTRACTS / "patch-valid.json").read_text(encoding="utf-8"))
KEY = {"X-Access-Key": "k"}
CLAUDE = "openrouter/anthropic/claude-opus-5.6"


def settings(**fields: Any) -> Settings:
    base: dict[str, Any] = {
        "llm_provider": "litellm",
        "llm_model": "gemini/gemini-3.5-flash-lite",
        "gemini_api_key": SecretStr("google-key"),
        "openrouter_api_key": SecretStr("router-key"),
        "access_key": SecretStr("k"),
    }
    return Settings(_env_file=None, **{**base, **fields})


def test_lists_only_models_with_a_key() -> None:
    assert [model.id for model in available_models(settings()).models] == [m[0] for m in SUPPORTED]
    no_router = available_models(settings(openrouter_api_key=SecretStr("")))
    assert {model.id.split("/")[0] for model in no_router.models} == {"gemini"}


def test_a_default_outside_the_list_is_offered_too() -> None:
    listed = available_models(settings(llm_model="gemini/other"))
    assert listed.default == listed.models[0].id == "gemini/other"


def test_each_model_gets_its_own_key() -> None:
    for model, key in ((CLAUDE, "router-key"), (None, "google-key")):
        gateway = get_llm_gateway(settings(), model)
        assert isinstance(gateway, LiteLLMGateway)
        assert gateway._api_key == key


def test_the_route_uses_the_chosen_model_and_refuses_others() -> None:
    asked: list[str | None] = []

    def gateways(model: str | None) -> MockLLMGateway:
        asked.append(model)
        return MockLLMGateway([MockReply(text=json.dumps(VALID))])

    app.dependency_overrides[get_settings] = lambda: settings()
    app.dependency_overrides[llm_gateways] = lambda: gateways
    try:
        client = TestClient(app)
        body = {"score": SCORE, "region": VALID["region"], "text": "busier"}
        assert client.get("/models").status_code == 401
        listed = client.get("/models", headers=KEY)
        assert CLAUDE in listed.text and "router-key" not in listed.text
        chosen = client.post("/edits", json={**body, "model": CLAUDE}, headers=KEY)
        assert chosen.json()["outcome"] == "verified"
        other = client.post("/edits", json={**body, "model": "openrouter/x/y"}, headers=KEY)
        assert other.status_code == 422
        assert asked == [CLAUDE]
    finally:
        app.dependency_overrides.clear()


def test_openrouter_gets_a_token_limit_and_a_schema_without_limits(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen: dict[str, Any] = {}
    real = litellm.completion

    def completion(**kwargs: Any) -> Any:
        seen.update(kwargs)
        return real(**kwargs, mock_response="{}")

    monkeypatch.setattr(litellm, "completion", completion)
    gateway = LiteLLMGateway(model=CLAUDE, api_key="router-key", timeout_s=5)
    gateway.complete([Message(role="user", content="hi")], json_schema=Patch.model_json_schema())
    assert seen["api_key"] == "router-key"
    assert seen["max_tokens"] == 32_000
    sent = json.dumps(seen["response_format"])
    assert "minimum" not in sent.lower() and "additionalProperties" in sent


def test_without_limits_keeps_the_structure() -> None:
    schema = {"type": "array", "minItems": 1, "items": {"type": "integer", "maximum": 5}}
    assert without_limits(schema) == {"type": "array", "items": {"type": "integer"}}


@pytest.mark.parametrize(("status", "words"), [(401, "key"), (402, "credit"), (404, "available")])
def test_a_refusal_says_why_and_is_not_tried_again(
    monkeypatch: pytest.MonkeyPatch, status: int, words: str
) -> None:
    class Refused(Exception):
        status_code = status

    def completion(**_: Any) -> Any:
        raise Refused("router-key")

    monkeypatch.setattr(litellm, "completion", completion)
    gateway = LiteLLMGateway(model=CLAUDE, api_key="router-key", timeout_s=5)
    with pytest.raises(LLMRefusedError, match=words) as raised:
        gateway.complete([Message(role="user", content="hi")])
    assert "router-key" not in str(raised.value)
