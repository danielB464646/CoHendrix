# ADR 0018: OpenRouter gives access to models beyond Gemini

## Context

FR24 and ADR 0008 let the producer choose the LLM model, and NFR14 asks for a swappable provider. Until now the server could only use one Gemini model from its settings. In the 29 Dec comparison most calls to the larger Gemini models failed, mainly on the quota of our free key.

## Options

1. A key and a setting for each provider (Anthropic, xAI, OpenAI and so on).
2. One OpenRouter key, which reaches all of them through LiteLLM (ADR 0013), beside the Gemini key.

## Decision

Option 2, asked for on 29 Dec 2026. The server has a fixed list of supported models in `cohendrix/llm/models.py`; adding one is one line. `GET /models` returns those whose key is set, the web client shows them in a list, and each request names its model. The server refuses a model that is not on the list. The default stays `gemini-3.5-flash-lite`. There are no chat windows yet, so the choice is per request.

Still open: who pays for the OpenRouter key, and whether it counts toward the $100 budget (ADR 0015).

## Why

One key and one bill cover every model, and the code that verifies edits does not change. The fixed list keeps a client from spending money on any model it likes.

Requests sent this way pass through OpenRouter as well as the model's provider, so the customer's sketches need consent first, as with Gemini.
