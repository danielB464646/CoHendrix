# ADR 0019: The time limit is per LLM call, and the producer can cancel

## Context

The requirements review set 60 s and 4 LLM calls for a whole request (NFR2, NFR5). ADR 0017 set both aside so that we could look for good edits first, and left the new limits open. The ARD still promised the old ones. In the comparisons of 29 Dec 2026 the default model finished its 5 successful edits in a median of 33 s, the longest in 69 s. Larger models had medians from 21 s to 401 s.

## Options

1. Keep 60 s for a whole request, and lose the slower models and many repairs.
2. Limit each LLM call, show the producer the time, let them cancel, and set a goal for the default model.

## Decision

Option 2, on 1 Jan 2027:

- One LLM call ends within 5 minutes (NFR2). There is no limit for the whole request.
- With the default model, the median request takes at most 60 s (NFR2).
- A request makes at most 4 patches, and stops after 8 calls that returned an error (NFR5).
- The producer can cancel a running request (FR27, new).

The final limits are set after the M3 baseline, by 28 Feb 2027.

## Why

The ARD should promise what the system does. How long a good edit takes depends mostly on the model, which the producer chooses. A producer who sees the time and can stop is not stuck. The numbers come from one 8-bar sketch, so they are a goal to measure against, not a final limit.
