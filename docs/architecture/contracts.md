# Contracts: Score, Patch and Rule

The three data structures every module shares (S1-23, #27). They are **frozen**: a change needs a PR approved by all four stewards ([development plan](../planning/development-plan.md)). Work that only uses them needs no extra approval.

The Pydantic models are the source of truth. The JSON Schemas and the TypeScript types are generated from them, and CI fails when they differ.

| Contract | What it is | Model | JSON Schema |
| --- | --- | --- | --- |
| Score | The sketch after import | [`score.py`](../../src/server/cohendrix/schemas/score.py) | [`score.schema.json`](../../src/contracts/score.schema.json) |
| Patch | One proposed edit of one region | [`patch.py`](../../src/server/cohendrix/schemas/patch.py) | [`patch.schema.json`](../../src/contracts/patch.schema.json) |
| Rule | One rule an edit must follow | [`rule.py`](../../src/server/cohendrix/schemas/rule.py) | [`rule.schema.json`](../../src/contracts/rule.schema.json) |

Examples are in [`tests/fixtures/contracts/`](../../tests/fixtures/contracts/). `EditRequest` and `EditResult`, which `POST /edits` takes and returns, are not frozen.

## Shared units

- **Time** is a position in quarter notes from the start of the sketch, as an exact fraction: `{"numerator": 35, "denominator": 2}` is 17.5. It does not depend on the resolution of the file.
- **Bars** count from 1. A bar lasts `4 * numerator / denominator` quarter notes of the time signature.
- **Pitch** is a MIDI number, 0–127 (60 is middle C). **Velocity** of a note is 1–127. **Channels** are 1–16.
- Unknown fields are refused, and values are not converted ("60" is not 60).

## Score

| Field | Content |
| --- | --- |
| `midi_type`, `source_track_count` | Type 0 or 1, and the number of tracks in the file |
| `time_signature` | One for the whole sketch |
| `duration`, `bar_count` | Length as a time, and the number of bars |
| `tracks` | `id`, `name`, `source_track`, `channel`, `is_drum` |
| `notes` | `id`, `track_id`, `pitch`, `velocity`, `start`, `end`, and four fields that only export needs: `on_index`, `off_index`, `release_velocity`, `release_as_note_on` |
| `tempo_events`, `midi_events` | Everything that is not a note, kept so that export writes it back unchanged (ARD 3.4) |

## Patch

| Field | Content |
| --- | --- |
| `region` | The locked region: `track_ids`, `start_bar`, `end_bar` (inclusive) |
| `added` | New notes: `id`, `track_id`, `pitch`, `velocity`, `start`, `end` |
| `removed` | Ids of notes to delete |
| `changed` | `note_id` with the new `pitch`, `velocity`, `start` and `end`, all four given |

A note id appears in at most one of the three lists. A patch cannot name anything that is not a note, and a changed note stays on its track.

A note is **in the region** only if it is on a locked track and both starts and ends inside the locked bars. A note that crosses an edge is protected (ARD 3.4).

## Rule

The four types of ARD Table 9. Each has an `id`, a `status`, a `source` and a `type`.

| Type | Value | Source |
| --- | --- | --- |
| `locked_region` | `track_ids`, `start_bar`, `end_bar` | `producer`; always `confirmed` |
| `key` | `name`, `pitch_classes` (0–11, C is 0) | `sketch` or `stated_constraint` |
| `pitch_range` | `track_id`, `lowest`, `highest` (inclusive) | `sketch` or `stated_constraint` |
| `rhythm_grid` | `step`, a length in quarter notes | `sketch` or `stated_constraint` |

`status` is `suggested`, `confirmed` or `rejected`. The tolerance of the rhythm grid is always 1/8 of the step, so it is not a field.

## Decisions

The points the drafts left open.

| # | Question | Decision | Why |
| --- | --- | --- | --- |
| 1 | What is the source of a locked region? | **New value** `producer`, and the status is always `confirmed`. | Table 9 says the producer sets it. It is not suggested from the sketch or translated from words. |
| 2 | How is a key named? | **New field** `name`, such as "A minor". Checks use only `pitch_classes`. | C major and A minor have the same pitch classes, so without a name the producer could not tell two suggestions apart (FR10). |
| 3 | Can a region skip bars? | No. It is one range of bars. | The grid marks one rectangle, and FR2 asks for one region per request. |
| 4 | Who assigns the id of an added note? | Our code. What the LLM writes there is replaced. | The LLM cannot be trusted to keep ids unique (challenge T4). |
| 5 | Who fills in the export fields of an added or changed note? | `apply_patch`. Notes that stay keep their ids. | The LLM does not need to know about MIDI events. |
| 6 | What if the patch names another region than the request? | It fails C1. Track order does not matter. | The producer's region decides, not the LLM's. |
| 7 | What about an unknown note id, or a change to a protected note that changes nothing? | Both fail C1. | A patch that names a protected note is wrong even when its values are the same. |
| 8 | Where is the limit of 16 bars × 4 tracks checked? | In `POST /edits`, not in the schema. | It is a limit on one request (NFR4) and may change without changing the format. |
| 9 | How is an edited suggestion stored? | As a confirmed rule with the new value. | A fourth status would add nothing that a check uses. |
| 10 | Where do the ranked key suggestions go? | Each is its own `key` rule. Confirming one stores one set. | The check needs one answer. |
| 11 | Can a range rule name a drum track? | The schema allows it. The range check must refuse it. | The schema does not know which tracks are drums. |

Points 3 to 8 are how the code already works. Points 1 and 2 change the Rule schema, which no feature uses yet.

## Changing a contract

1. Change the Pydantic model and the decision here.
2. Regenerate the JSON Schema and the TypeScript types (commands in the [README](../../README.md)) and update the examples.
3. Open a PR and get approval from all four stewards. `CODEOWNERS` requests the reviews.
