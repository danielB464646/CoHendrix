"""A limit on how long a whole HTTP answer may take.

The timeout of `httpx` is the longest silence between two pieces of an answer, not the
total. OpenRouter sends blank lines while a model thinks, and each one starts that
timeout again, so a slow model was never stopped.
"""

import time
from collections.abc import Iterator

import httpx


class _LimitedStream(httpx.SyncByteStream):
    def __init__(self, stream: httpx.SyncByteStream, request: httpx.Request, end: float) -> None:
        self._stream = stream
        self._request = request
        self._end = end

    def __iter__(self) -> Iterator[bytes]:
        for chunk in self._stream:
            if time.monotonic() > self._end:
                raise httpx.ReadTimeout("The answer took too long", request=self._request)
            yield chunk

    def close(self) -> None:
        self._stream.close()


class DeadlineTransport(httpx.BaseTransport):
    """Stops an answer that is not complete `limit_s` seconds after its request.

    The time is checked when something arrives. Silence is still limited by the
    timeout of `httpx`, so use both.
    """

    def __init__(self, limit_s: float, transport: httpx.BaseTransport | None = None) -> None:
        self._limit_s = limit_s
        self._transport = transport or httpx.HTTPTransport()

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        end = time.monotonic() + self._limit_s
        response = self._transport.handle_request(request)
        assert isinstance(response.stream, httpx.SyncByteStream)
        response.stream = _LimitedStream(response.stream, request, end)
        return response

    def close(self) -> None:
        self._transport.close()
