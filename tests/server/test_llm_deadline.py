"""The total time limit of one LLM call, against a slow server on this machine."""

import json
import threading
import time
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import litellm
import pytest

from cohendrix.llm import LLMTimeoutError, Message
from cohendrix.llm.litellm_gateway import LiteLLMGateway

ANSWER = {
    "id": "x",
    "object": "chat.completion",
    "created": 1,
    "model": "m",
    "choices": [
        {"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": "hi"}}
    ],
    "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
}


class SlowModel(BaseHTTPRequestHandler):
    """Thinks for 3 s and sends a blank line every 0.1 s, as OpenRouter does."""

    def do_POST(self) -> None:
        self.rfile.read(int(self.headers["content-length"]))
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.end_headers()
        try:
            for _ in range(30):
                time.sleep(0.1)
                self.wfile.write(b"\n")
            self.wfile.write(json.dumps(ANSWER).encode())
        except OSError:
            pass  # the client hung up, as it should

    def log_message(self, format: str, *args: Any) -> None:
        pass


@pytest.fixture
def gateway(monkeypatch: pytest.MonkeyPatch) -> Iterator[LiteLLMGateway]:
    server = ThreadingHTTPServer(("127.0.0.1", 0), SlowModel)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    real = litellm.completion
    monkeypatch.setattr(
        litellm,
        "completion",
        lambda **kwargs: real(**kwargs, api_base=f"http://127.0.0.1:{server.server_port}"),
    )
    yield LiteLLMGateway(model="openrouter/a/b", api_key="test", timeout_s=1)
    server.shutdown()
    server.server_close()


def test_blank_lines_do_not_extend_the_limit(gateway: LiteLLMGateway) -> None:
    start = time.monotonic()
    with pytest.raises(LLMTimeoutError):
        gateway.complete([Message(role="user", content="x")])
    assert time.monotonic() - start < 2.9


def test_a_slow_answer_within_the_limit_arrives(gateway: LiteLLMGateway) -> None:
    reply = gateway.complete([Message(role="user", content="x")], timeout_s=30)
    assert reply.text == "hi"
