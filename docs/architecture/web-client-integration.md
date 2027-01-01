# Web client integration points

How the web client (`src/client/`, Eden) depends on the other layers, and what each layer owner needs to keep in step with it. Written with S1-15 (#18, PR #37) and S1-16 (#19); update it when an item is settled or a new dependency appears.

**For agents and reviewers:** read this before you change `src/contracts/`, `tests/fixtures/contracts/`, a server route the client calls, the client `Dockerfile`, `.dockerignore` or `compose.yaml`. Items marked *provisional* were chosen on the client side and still need the other owner's agreement; if your change settles one differently, update the client in the same PR or tell Eden, and update this note.

## How the client is wired

- **Score types.** `src/client/src/api/types.ts` re-exports the generated types from `src/contracts/score.ts` (type-only import, erased at build time). The client never copies the types. The client Docker build copies `src/contracts/` for `tsc`.
- **API client.** `src/client/src/api/client.ts`: `getHealth()` → `GET /health`; `uploadSketch(file)` → `POST /sketches`, which gives the Score and an optional import notice (P9). A non-2xx answer becomes `ApiError { status, detail }`, and the upload screen shows `detail` to the producer.
- **Configuration.** `VITE_API_URL` (server base URL), `VITE_ACCESS_KEY` (deployment key, NFR17) and `VITE_EXAMPLE_SCORE` (`true` answers uploads locally with an example Score, until S1-06 exists), read at build time from `src/client/.env.local` or Docker build arguments. Both end up in the JavaScript bundle.
- **CI.** The `Client` job runs on every pull request, so a contract change that breaks the client fails CI on that PR, not later.

## Platform: Oren (S1-06 #9, CI, Docker)

| # | Item | Status |
| --- | --- | --- |
| P1 | Access key header: the client sends `X-Access-Key: <key>`, and the server checks the same header (`ACCESS_KEY_HEADER` in `src/server/cohendrix/api/auth.py`) against `ACCESS_KEY`. Changing it means changing both files. | Settled (S1-06) |
| P2 | `POST /sketches` is `multipart/form-data` with the file in a field named `file`, and returns the Score JSON. | Settled (S1-06) |
| P9 | `POST /sketches` adds the header `X-Import-Notice` when the importer ended notes that have no release in the file. The client shows the text as is, above the grid. CORS must expose the header (`IMPORT_NOTICE_HEADER` in `src/server/cohendrix/api/sketches.py` and `src/client/src/api/client.ts`). | Provisional |
| P3 | Rejections (FR25: not a valid MIDI file, time-signature change, missing key) come back as FastAPI's `{"detail": "<reason in English>"}`, `detail` a string: 422 for an invalid file, 401 for a missing or wrong key, 413 for a file over 2 MiB, 503 when the server has no key set. The client shows the string as is (NFR16: UI in English). | Settled (S1-06) |
| P7 | `POST /edits` takes JSON `{score, region, text}` and returns `RecordedResult` (`src/server/cohendrix/schemas/run.py`): a verified patch with the patched Score, or an abstain with the reason and the C1 violations, plus the `run_id` of its run record. The client sends accept or reject to `POST /runs/{run_id}/decision`. The client's `EditResult` in `src/client/src/api/types.ts` is written by hand, so change both together. The Score travels with each request because the server has no chat windows yet. | Provisional (hackathon) |
| P8 | `POST /exports` takes a Score as JSON and returns the `.mid` bytes (`audio/midi`). Accepting an edit happens in the client: it replaces its Score with the one from `EditResult`. | Provisional (hackathon) |
| P4 | CORS: in development the client runs on `http://localhost:5173` and the server on `http://localhost:8000`, so the server must allow that origin and the `X-Access-Key` header. S1-06 chose CORS: the server allows the origins in `CORS_ORIGINS` (default `http://localhost:5173` and the Docker client at `http://localhost:8080`) and the key header. A deployment on another address adds its origin there. | Settled (S1-06) |
| P5 | Docker: the client image needs `src/contracts/` and (from S1-16) `tests/fixtures/contracts/`. Do not add those paths to `.dockerignore`. | Required |
| P6 | Deployment per producer (NFR17): `VITE_API_URL` and `VITE_ACCESS_KEY` are baked in at build time, so each deployment needs its own client build (or a runtime config file served by nginx). `compose.yaml` now builds the local Docker client with `VITE_API_URL=http://localhost:8000` and `VITE_ACCESS_KEY=${ACCESS_KEY}` from `.env`; real per-producer deployments are still open. | Open |

## MIDI and contract: Stav (S1-07 #10, workshop #27)

| # | Item | Status |
| --- | --- | --- |
| M1 | Keep the generated types at `src/contracts/score.ts` (generated from `score.schema.json`). If the file moves or is renamed, update the path in `src/client/src/api/types.ts`. | Required |
| M2 | After regenerating `score.ts`, run `npm ci && npm run typecheck` in `src/client/` (CI does it too) and mention any client break in the PR. | Required |
| M3 | Fields the client reads now or in S1-17: `tracks[].id`, `name`, `is_drum`; `bar_count`; `time_signature`; `notes[].track_id`, `start`, `end`. Renaming them means a client change. | Frozen ([contracts](contracts.md)) |
| M4 | The client's example mode (`VITE_EXAMPLE_SCORE=true`, S1-16) and its tests load `tests/fixtures/contracts/score-drums.json`. Keep the example files valid against the current contract, and keep that path or update `src/client/src/api/example.ts` and `src/client/src/test-scores.ts`. | Required |

## Verifier: Daniel (S1-08 #11, S1-09, S1-14; repository admin)

| # | Item | Status |
| --- | --- | --- |
| V1 | Patch and Rule types are generated at `src/contracts/patch.ts` and `src/contracts/rule.ts`, the same way as `score.ts`. Each file declares its own `MusicalTime` because each JSON Schema is standalone; alias the import if a client file needs two of them. The client imports `LockedRegion` from `patch.ts` for the edit request (hackathon goal 2). | Frozen ([contracts](contracts.md)) |
| V2 | `CODEOWNERS` lists all four stewards on `src/contracts/`, the schema models, the contract fixtures and the export scripts. GitHub still counts one code-owner approval until branch protection (#7) requires more, so a schema change is not enforced as four approvals yet. | Open with #7 |

## Team (contract workshop #27)

- The contracts are frozen ([contracts.md](contracts.md)). The freeze changed only the Rule schema, which the client does not use yet.
