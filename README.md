# CoHendrix

CoHendrix is the university software-engineering team repository. It is the knowledge base for the project (requirements, decisions, meetings, and communications) and the home for the code once implementation starts.

## Repository map

| Path | What belongs here |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Shared rules for every agent and human |
| [`CLAUDE.md`](CLAUDE.md) | Claude entry point: read `AGENTS.md` first |
| [`.cursor/rules/project.mdc`](.cursor/rules/project.mdc) | Cursor rule, always applied; points at `AGENTS.md` |
| [`CONTEXT.md`](CONTEXT.md) | Living one-page current state |
| [`CHANGELOG.md`](CHANGELOG.md) | Append-only log of changes |
| [`docs/requirements/`](docs/requirements/) | ARD and specifications (markdown source of truth) |
| [`docs/planning/`](docs/planning/) | Development plan, sprint plans, handoff notes |
| [`docs/architecture/`](docs/architecture/) | Diagrams and design notes |
| [`docs/decisions/`](docs/decisions/) | ADRs: numbered files, one decision per file |
| [`meetings/`](meetings/) | Summaries named `YYYY-MM-DD-topic.md` |
| [`meetings/transcripts/`](meetings/transcripts/) | Raw transcripts when a summary is not enough |
| [`comms/digests/`](comms/digests/) | Weekly digests named `YYYY-Www.md` |
| [`comms/emails/`](comms/emails/) | Important emails, kept verbatim |
| [`deliverables/`](deliverables/) | Non-code binaries in `YYYY-MM-DD-name/` folders |
| [`tasks/backlog.md`](tasks/backlog.md) | Task backlog |
| [`src/`](src/) | Application code: the server in `src/server/`, the web client in `src/client/` |
| [`tests/`](tests/) | Tests: `tests/server/` for the server (client tests sit next to their components, see below) |

Read [`CONTEXT.md`](CONTEXT.md) and the latest [`CHANGELOG.md`](CHANGELOG.md) entry before changing anything. Follow [`AGENTS.md`](AGENTS.md) for where new material goes.

## Run the project

Two ways: everything in Docker, to try the app, or the server and the client on your computer, to change the code. Both need the settings of step 1. [Already have the project?](#update-an-existing-copy) shows what to do after a pull.

### 1. Get the code and make your `.env`

```sh
git clone https://github.com/danielB464646/CoHendrix.git
cd CoHendrix
cp .env.example .env
```

Open `.env` and set these lines. The others can stay as they are.

| Line in `.env` | Set it to | Why |
| --- | --- | --- |
| `POSTGRES_PORT` | `5433` if PostgreSQL is already installed on your computer, otherwise leave `5432` | Two databases cannot share a port |
| `POSTGRES_PASSWORD` | Any password you choose | The database is created with it on its first start |
| `RECORD_RUNS` | `true` | Keeps a [record of every edit request](#run-records). With `true` the database must be running, or edits are refused. Docker Compose ignores this line and always records |
| `LLM_PROVIDER` | `litellm` | Asks a real model. With `mock` nothing is spent, but edit requests fail unless you give it [recorded replies](#the-llm) |
| `GEMINI_API_KEY` | Your key from https://aistudio.google.com/apikey | For the default model |
| `OPENROUTER_API_KEY` | A key from https://openrouter.ai/keys, or empty | Only for Claude, GPT, Grok and other paid models |

`.env` holds your keys. It is git-ignored: never commit it, and never paste a key into a chat, an issue or a pull request.

### 2a. Everything in Docker

Needs [Docker Desktop](https://docs.docker.com/get-started/get-docker/), and it must be running.

```sh
docker compose up --build
```

Open http://localhost:8080. Stop with `Ctrl+C`.

### 2b. Server and client on your computer

Needs Docker Desktop for the database, [uv](https://docs.astral.sh/uv/getting-started/installation/) (it installs Python 3.13 itself) and Node 24 or later. Use two terminals.

Terminal 1, from the root of the project: the database and the server.

```sh
docker compose up -d db
uv sync
uv run uvicorn cohendrix.main:app --reload
```

Terminal 2: the client. Copy its settings file once; its access key already matches the one in `.env.example`.

```sh
cd src/client
cp .env.example .env.local
npm ci
npm run dev
```

Open http://localhost:5173. The server runs at http://localhost:8000, with its API docs at http://localhost:8000/docs. Restart the server after you change `.env`.

To work without Docker, set `RECORD_RUNS=false` and skip `docker compose up -d db`. Everything works, but edit requests are not recorded.

### Update an existing copy

After every pull, from the root of the project:

```sh
uv sync
npm ci --prefix src/client
```

**New in January 2027:** edit requests are recorded in PostgreSQL. Add `RECORD_RUNS=true` to your `.env` (and set `POSTGRES_PORT=5433` if PostgreSQL is already installed on your computer), run `docker compose up -d db`, and restart the server. Without the new line the app works as before and records nothing.

### If something does not work

| What you see | What to do |
| --- | --- |
| "The server cannot reach its database" | Start Docker Desktop and run `docker compose up -d db`, or set `RECORD_RUNS=false` and restart the server |
| The server log says `password authentication failed` | If PostgreSQL is also installed on your computer, the server may be talking to that one: set `POSTGRES_PORT=5433` as above. Otherwise, the database keeps the password of its first start. Put that password back in `.env`, or start over with `docker compose down -v`, which **deletes every record** |
| `port is already allocated` or `ports are not available` for 5432 | Another PostgreSQL uses the port. Set `POSTGRES_PORT=5433` in `.env`, run `docker compose up -d db` again and restart the server |
| A change in `.env` has no effect in VS Code | VS Code can copy `.env` into a terminal when it opens, and those old values win. Close the terminal, open a new one and start the server there |
| "Missing or invalid access key" | `ACCESS_KEY` in `.env` and `VITE_ACCESS_KEY` in `src/client/.env.local` must be the same. Restart both, or rebuild with `docker compose up --build` |
| "The LLM returned an error" on every edit | Check `LLM_PROVIDER=litellm` and the key in `.env`, and restart the server |

## The server

The server is Python 3.13, FastAPI and Pydantic, managed with [uv](https://docs.astral.sh/uv/). Code lives in `src/server/cohendrix/`, tests in `tests/server/`. Schema models are in `cohendrix/schemas/` and the verifier in `cohendrix/verifier/`.

### Score and MIDI import

The [Score contract](src/contracts/score.schema.json) is frozen; its fields and how to
change it are in [`docs/architecture/contracts.md`](docs/architecture/contracts.md).
The [Python model](src/server/cohendrix/schemas/score.py) is the source of truth.
To regenerate the schema and its [TypeScript types](src/contracts/score.ts):

```sh
uv run python scripts/export_score_schema.py
npx --yes --package=json-schema-to-typescript@15.0.4 json2ts --cwd src/contracts -i src/contracts/score.schema.json -o src/contracts/score.ts
```

The [contract fixtures](tests/fixtures/contracts/) show drums and notes crossing
bar lines. Positions are exact fractions of a MIDI quarter note from zero. Bars
are counted from 1, with length `4 * meter numerator / meter denominator` in
quarter notes. `bar_count` includes trailing silence from end-of-track events.
Time signature defaults to 4/4; when no tempo event applies, MIDI's default
tempo is 500,000 microseconds per quarter (120 BPM).

Call `cohendrix.midi_import.import_midi(data: bytes)` to get a `Score`, or catch
`MidiImportError` to report why an input was rejected. The importer reads SMF
types 0 and 1 and separates channels within a source track (channel numbers are
1-based). Channel 10 defaults to drums without remapping pitches.
A track with no name, or named "untitled", is named after its General MIDI instrument
(`cohendrix.instruments`), or by number when the file names no instrument. Note IDs
are assigned deterministically from their original source track and onset
index; editing code should keep those IDs when a note moves. Repeated,
overlapping notes on the same channel and pitch are paired oldest first.
A note with no release in the file is ended at the next note of the same pitch and
channel, or at the end of its track, so one bad note does not reject a sketch or change
the length of later notes. `read_sketch` also returns how many notes were ended this way.

Tempo events store the original MIDI tempo value. Other non-note events store
the MIDI message bytes as decoded by `mido` (without delta ticks), with source
track, position and event order for export.

`cohendrix.midi_export.export_midi(score)` writes the `.mid` file (#15), and
`POST /exports` serves it. Import, export and import again gives an identical
Score, but not identical bytes. The file uses 480 ticks per quarter note, or a
multiple when the sketch needs one. If no resolution holds every position (rare),
positions round to the finest grid.

`cohendrix.patching.apply_patch(score, patch)` applies a checked patch. The patch
has no MIDI event indexes or release fields, so our code fills them in: a new note
gets release velocity 64, a changed note keeps its own. `POST /edits` also exports
the result and reads it back, and abstains if any note came out different. That
happens when a new note sits inside a longer one of the same pitch, because a MIDI
release does not say which note it ends.

### Run records

The server keeps a record of every edit request in PostgreSQL (FR18): the sketch, the
region, the request and the model; every LLM reply or error with its check, time, tokens
and cost; and the outcome. [Run the project](#run-the-project) says how to turn it on.

**One record is one request**, not one song and not one session: three requests on the
same sketch make three records, each with the sketch as it was at that moment. There are
no chat windows yet, so all records are in one list and nothing links those of the same
sketch. When windows are added (FR22, FR23), each record will belong to a window, and the
records of a window will be its history.

To see your records, open http://localhost:8000/docs, choose `GET /runs`, and enter your
`ACCESS_KEY` as `x-access-key`.

If recording is on and the database cannot be reached, edit requests are refused with
status 503 before the LLM is called. The server creates and updates its tables itself
(Alembic, `cohendrix/migrations`).

| Route | What it does |
| --- | --- |
| `GET /runs?limit=50` | The latest runs, newest first, without the sketches |
| `GET /runs/{id}` | The whole record |
| `POST /runs/{id}/decision` | `{"decision": "accepted"}` or `"rejected"`; the client sends it |
| `DELETE /runs/{id}` | Deletes the record with its sketch (NFR11) |

`POST /edits` returns the `run_id`. A run is `ready` until the producer decides;
then `accepted` or `rejected`. Without an edit it is `blocked` (our code refused every
patch), `failed` (no answer from the LLM) or `cancelled`. A run that stays `running` was
cut off when the server stopped.

`cohendrix.runs.replay(run)` processes the stored replies again without the LLM and gives
the same verdicts and the same sketch (NFR9). API keys are never recorded (NFR12).

The tests of run records and of the [full flow](tests/server/test_full_flow.py) (upload, edit, C1, decision, export, record) need PostgreSQL and are skipped without it; CI always runs them.
They empty the database they get, so use a separate one:

```sh
docker run --rm -d --name cohendrix-test-db -e POSTGRES_PASSWORD=test -e POSTGRES_DB=cohendrix_test -p 127.0.0.1:5434:5432 postgres:17
TEST_DATABASE_URL=postgresql+psycopg://postgres:test@127.0.0.1:5434/cohendrix_test uv run pytest
docker stop cohendrix-test-db
```

### Key of the sketch

`POST /keys` takes a Score and returns its likely key, which the grid page shows above
the grid: `{"clear": true, "keys": ["E-flat major"]}`. When no key leads clearly, `keys`
has the three closest ones, best first; with too few notes it is empty. Drums do not
count. It is one estimate for the whole sketch, it can be wrong, and nothing is checked
against it (`cohendrix.keys`).

### Upload a sketch

`POST /sketches` (S1-06) takes a `multipart/form-data` upload with the MIDI file in
the field `file` and returns its Score as JSON. Nothing is stored yet. The file name
and extension do not matter; the content does.

```sh
curl -H "X-Access-Key: $ACCESS_KEY" -F file=@tests/server/fixtures/midi/drums.mid \
  http://localhost:8000/sketches
```

| Status | When | `detail` |
| --- | --- | --- |
| 200 | The file imported | (the Score) |
| 401 | `X-Access-Key` missing or wrong (NFR17) | `Missing or invalid access key` |
| 413 | Larger than `MAX_UPLOAD_BYTES` (2 MiB) | the limit |
| 422 | Not a MIDI file the Score can represent (FR25), e.g. not a Standard MIDI File, or a time-signature change | the importer's reason, in English |
| 503 | The server has no `ACCESS_KEY` set | how to fix it |

Errors use FastAPI's `{"detail": "<reason>"}` with `detail` a string. A 200 has an
`X-Import-Notice` header when the importer ended unfinished notes; the client shows its
text above the grid. Every route
except `GET /health` needs the key. CORS allows the origins in `CORS_ORIGINS`
(the Vite dev server and the Docker client by default) and the `X-Access-Key`
header. The key is a shared secret per deployment, sent by the browser, so it
keeps out people without the link rather than being real authentication.

### Patch, Rule and the C1 check

Both are frozen, like Score. The fields, the decisions behind them and how to change them are in [`docs/architecture/contracts.md`](docs/architecture/contracts.md).

| Contract | Model | JSON Schema | TypeScript |
| --- | --- | --- | --- |
| Patch (S1-08, #11) | [`patch.py`](src/server/cohendrix/schemas/patch.py) | [`patch.schema.json`](src/contracts/patch.schema.json) | [`patch.ts`](src/contracts/patch.ts) |
| Rule (S1-09, #12) | [`rule.py`](src/server/cohendrix/schemas/rule.py) | [`rule.schema.json`](src/contracts/rule.schema.json) | [`rule.ts`](src/contracts/rule.ts) |

A patch is one edit of one locked region: notes added, note ids removed, and notes changed (new pitch, velocity, start and end). It has no fields for controllers, pitch bend, program changes or tempo (ARD 3.4). Note times use the same quarter-note fractions as Score. Examples, including one patch that breaks C1 and one that names a tempo event, are in [`tests/fixtures/contracts/`](tests/fixtures/contracts/).

A rule is one of the four Table 9 types (locked region, key, pitch range, rhythm grid), with a status (`suggested`, `confirmed`, `rejected`) and a source (`sketch` or `stated_constraint`; `producer` for the locked region). The rhythm-grid tolerance is plus or minus 1/8 of the step and is not a field. One example of each type is in the same fixtures folder.

`check_protected_bars(score, patch, region)` in `cohendrix.verifier` is the C1 check (S1-25, #29). It is a pure function: pass or fail, plus the exact violations. A note is inside the region only when it is on a locked track and both starts and ends in the locked bars. A note that ends exactly on the region's end bar line is inside. A note that crosses an edge is protected. Bars count from 1.

Regenerate the Patch and Rule schemas and types the same way as Score:

```sh
uv run python scripts/export_patch_schema.py
uv run python scripts/export_rule_schema.py
npx --yes --package=json-schema-to-typescript@15.0.4 json2ts --cwd src/contracts -i src/contracts/patch.schema.json -o src/contracts/patch.ts
npx --yes --package=json-schema-to-typescript@15.0.4 json2ts --cwd src/contracts -i src/contracts/rule.schema.json -o src/contracts/rule.ts
bash scripts/check_contract_types.sh   # fails when any of the three .ts files is stale
```

### The LLM

Every LLM call goes through `cohendrix.llm`: build a gateway with `get_llm_gateway(get_settings())` and call `complete(messages, json_schema=..., timeout_s=...)`. It returns the raw reply text with tokens, latency and cost; it raises `LLMTimeoutError` or `LLMError`, and the caller abstains (FR17).

`POST /edits` (`cohendrix.edit`) uses it: it sends the sketch, the region and the request, parses the reply as a Patch, and returns the patch only if the C1 check passes, the result survives MIDI export, and the change can be heard (shorter drum hits alone cannot). A refused patch goes back to the LLM with the reason, up to 3 times, and a failed call is tried again, up to 8 failures; then the request abstains with a reason. One call may take 5 minutes, and a request has no total time limit for now, since quality comes before speed (ADR 0019); an edit usually takes 10 to 70 s, and longer when the model is overloaded. The default is `gemini-3.5-flash-lite` with high reasoning, chosen in the [29 Dec comparison](deliverables/2026-12-29-model-comparison/).

`LLM_PROVIDER` in `.env` picks the implementation:

- `mock` (the default, and always in tests and CI): plays recorded replies and costs nothing. Point `LLM_MOCK_REPLIES_DIR` at a folder of `*.json` files, played in file-name order, the last one repeating. A file is `{"text": "..."}`, `{"text": "...", "delay_s": 3}` for a slow reply, or `{"fault": "error"}` / `{"fault": "timeout"}`. In tests, build `MockLLMGateway([MockReply(...)])` directly; examples are in `tests/server/fixtures/llm/`.
- `litellm`: calls `LLM_MODEL` (for example `gemini/gemini-3.5-flash-lite`) with `GEMINI_API_KEY`. This spends the shared $100 budget (ADR 0015), so use it on purpose. Each call is logged with model, tokens, latency and cost.

**Claude, Grok, GPT and other models** (ADR 0018): set `OPENROUTER_API_KEY` in `.env` with a key from https://openrouter.ai/keys, keep `LLM_PROVIDER=litellm`, and restart the server. The grid page then lists them under "AI model", and each request goes to the chosen one. The list is in [`cohendrix/llm/models.py`](src/server/cohendrix/llm/models.py); to add a model, add one line with its OpenRouter name. `GET /models` returns the models whose key is set. These calls cost money per token; prices are on https://openrouter.ai/models.

### Checks

Each runs with one command from the repository root:

| Check | Command |
| --- | --- |
| Tests | `uv run pytest` |
| Lint | `uv run ruff check .` |
| Format | `uv run ruff format .` (CI: `uv run ruff format --check .`) |
| Types | `uv run mypy` |

Add a dependency with `uv add <package>` (or `uv add --dev <package>` for tools) and commit both `pyproject.toml` and `uv.lock`.

## The web client

The client is React 19 and TypeScript, built with [Vite](https://vite.dev/), in `src/client/`. [Run the project](#run-the-project) says how to start it; Docker Compose serves the built client with nginx. Run every command below from `src/client/`.

The app shell (`src/App.tsx`) switches between an upload page and a grid page (`src/pages/`). On the upload page (S1-16) the producer chooses a `.mid` file and uploads it to `POST /sketches`; on success the grid page opens with the returned Score, and on rejection the page shows the server's reason (FR25). The grid page (S1-17) shows the Score as a track × bar grid (`src/grid/`): a row per track (drum tracks marked), a column per bar, and a filled cell where the track has notes in that bar. A note that ends exactly on a bar line does not fill the next bar, as in the Score contract. Each cell also draws its notes, by time and pitch, for looking only. After an edit, the bars it changes are green with a dot, and two small grids show the edited tracks before and after. While playing, a line moves over the tracks. `src/audio/` plays the sketch, or only the marked tracks and bars when some are marked, and an edit before and after (FR21), with pause, using Tone.js. Piano channels (General MIDI programs 1 to 8) play recordings of a real piano, loaded on the first play from `public/piano/`; drum tracks play recordings of a real drum kit from `public/drums/`, except percussion that has no recording there; everything else uses simple synths, so it will not sound like the DAW. The piano is the Salamander Grand Piano by Alexander Holm ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)); the drums are Virtuosity Drums by Versilian Studios and Karoryfer Samples (CC0). Playback follows the sustain pedal (MIDI controller 64): a note that ends while the pedal is down sounds until the pedal is lifted or the same pitch is played again on that channel. The grid still draws the written length. The shell uses a state switch rather than a router: there are two pages, and the grid shows a Score held in memory, so there is no URL worth linking to yet. The grid page is hidden, not removed, while the upload page is shown, so a running request and an edit that waits for a decision are kept. Uploading a new sketch cancels the request and records the waiting edit as rejected.

**Tests sit next to the components** (`App.tsx` and `App.test.tsx` in `src/client/src/`), not in `tests/`. Vitest and TypeScript resolve React from `src/client/node_modules`, which a file under `tests/` cannot reach. Tests use Vitest with React Testing Library and jsdom; `src/test-setup.ts` adds the jest-dom matchers.

### Client configuration

The API client (`src/api/client.ts`) reads the server address and access key from environment variables, never from code. Vite reads them from `src/client/.env.local` (git-ignored) at dev and build time; copy [`src/client/.env.example`](src/client/.env.example) to start.

| Variable | Meaning |
| --- | --- |
| `VITE_API_URL` | Server base URL, e.g. `http://localhost:8000`. Required for any API call; the app still renders without it. |
| `VITE_ACCESS_KEY` | Deployment access key (NFR17), sent in the `X-Access-Key` header. Must match the server's `ACCESS_KEY`, or uploads get 401. |
| `VITE_EXAMPLE_SCORE` | `true` runs without a server: an upload of a MIDI file returns the example Score [`tests/fixtures/contracts/score-drums.json`](tests/fixtures/contracts/score-drums.json), and any other file is rejected as the server would. Use it to work on the client without a server. |

`VITE_*` values are built into the JavaScript bundle, so anyone who can open the page can read them. For the Docker image, pass them as build arguments: `docker build -f src/client/Dockerfile --build-arg VITE_API_URL=http://localhost:8000 .`

**Score types.** The client does not copy the Score types. `src/api/types.ts` re-exports them from [`src/contracts/score.ts`](src/contracts/score.ts), which is generated from `src/contracts/score.schema.json` (frozen). The import is type-only, so it is erased at build time; `tsc` reads the file from `src/contracts/`, which is why the client Dockerfile copies that folder too (and `tests/fixtures/contracts/` for example mode; `vite.config.ts` lets the dev server read that one folder). When the contract changes, regenerate `score.ts` and run `npm run typecheck` to see what the client must update.

### Client checks

| Check | Command |
| --- | --- |
| Tests | `npm test` (watch mode: `npm run test:watch`) |
| Lint | `npm run lint` (ESLint) |
| Format | `npm run format` (CI-style check: `npm run format:check`; Prettier) |
| Types | `npm run typecheck` (`tsc --noEmit`) |
| Build | `npm run build` (output in `dist/`) |

Add a dependency with `npm install <package>` (or `npm install -D <package>` for tools) and commit both `package.json` and `package-lock.json`.

## CI and merging

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request and on every push to `main`:

| Check | What it runs |
| --- | --- |
| `Server` | `uv sync --locked`, ruff lint and format, mypy, pytest, then a check that `src/contracts/*.ts` matches the committed JSON Schemas |
| `Client` | `npm ci`, then `npm run lint`, `npm run typecheck`, `npm test` in `src/client/` |
| `Docker images (server)` | builds `src/server/Dockerfile` |
| `Docker images (client)` | builds `src/client/Dockerfile` |

Each job stops after 10 minutes. uv, npm and Docker layers are cached. CI never calls a real LLM: no LLM key is stored in GitHub secrets, and tests use the mock LLM (S1-05).

`main` is protected: changes go in through a pull request, all four checks must pass, and one person other than the author must approve.
