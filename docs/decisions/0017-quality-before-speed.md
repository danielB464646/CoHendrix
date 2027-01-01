# ADR 0017: Quality of the LLM's edits before speed, for now

## Context

NFR2 ends every request within 60 s, and NFR5 allows at most 4 LLM calls. To fit, the code gave each call 45 s, used a small model with medium reasoning, and showed it one bar of context on each side. When the team tried the app at the hackathon, the edits were often thin.

## Options

1. Keep the 60 s limit and tune inside it.
2. Set the limits on time aside, and look for the best edits first.

## Decision

Option 2, decided by the team on 29 Dec 2026, until the team discusses response time again:

- A request has no total time limit. One call may take up to 5 minutes, only so that a call that hangs does not block the producer forever.
- When model, reasoning effort, prompt or context is chosen, the better musical result wins, not the faster one.
- Up to 3 repairs stay (FR17). A failed call, such as an overloaded model, no longer uses up a repair, so a request may make more than the 4 calls of NFR5.

The first choice under this rule is `gemini-3.5-flash-lite` with high reasoning, by a narrow margin over medium, from a small live [comparison](../../deliverables/2026-12-29-model-comparison/) (30 runs, one sketch).

NFR2 and NFR5 are not met on purpose while this decision holds. The ARD text is not changed yet: once we know how long good edits take, the team sets new limits and updates the ARD. What does not change: protected bars (C1), every check in code, the $100 budget (ADR 0015), and the log of tokens, latency and cost of each call.

**Update, 1 Jan 2027:** the ARD now has new limits, in [ADR 0019](0019-time-limit-per-call-and-cancel.md). Quality still comes before speed.

## Why

A fast edit the producer rejects is worth nothing. Measuring good edits first tells us which time limit is realistic.
