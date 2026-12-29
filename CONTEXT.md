# Context

Living one-page snapshot. Update this when status, goals, or open questions change.

## Project

**Name:** Co-Hendrix

University software-engineering team repository: knowledge base and code.

Team on the requirements review: Oren Kashani · Stav Ronen · Daniel Blanga · Eden Sabika. Advisor: Dr. Avi Segal.

## Status

Requirements review is done (10 Nov 2026). The ARD is being written in [`docs/requirements/ard.md`](docs/requirements/ard.md): the Abstract and Chapters 1–5 are approved by the team and were revised in a review pass on 15 Nov 2026 (contradictions and missing details fixed; decisions in ADRs 0002–0012); Appendices A–D are drafted and await team review; a final pass is not done yet.

Development is planned in [`docs/planning/development-plan.md`](docs/planning/development-plan.md) (22 Nov 2026): method C, a shared walking skeleton until the hackathon on 29 Dec 2026, then feature ownership. Sprint 1 (23 Nov – 6 Dec) has 24 issues (#5–#25 and #27–#29) on the [Main project Kanban](https://github.com/users/danielB464646/projects/2) board, assigned by layer: Oren platform, Stav MIDI, Daniel verifier, Eden web client (ADR 0016). The Alpha deck for the 1 Dec seminar is drafted: [`deliverables/2026-12-01-alpha-plan/`](deliverables/2026-12-01-alpha-plan/); slide 9 ("where we are") is filled in on 30 Nov. Context from the planning chat: [`docs/planning/2026-11-22-handoff.md`](docs/planning/2026-11-22-handoff.md).

Code on `main` (24 Nov 2026; how to run and check it is in the README):

- Issue and PR templates and `CODEOWNERS` (S1-02, #5, closed).
- Server skeleton: FastAPI + Pydantic in `src/server/cohendrix/`, PostgreSQL in Docker Compose, uv, ruff, mypy, pytest (S1-03, #6, closed).
- CI on GitHub Actions: `Server`, `Client`, `Docker images (server)`, `Docker images (client)`; the client checks skip until `src/client/` exists (S1-04, #7, open: branch protection on `main` is not set yet).
- LLM gateway `cohendrix.llm` on LiteLLM, with a mock LLM that tests and CI always use (S1-05, #8, closed).

Hackathon, 29 Dec 2026: the team works as a mob on one computer today, one goal at a time; the goals are in [`deliverables/2026-12-29-hackathon-goals/`](deliverables/2026-12-29-hackathon-goals/). Goal 1 (upload) runs end to end on `main` with a synthetic 4-track file. Goal 2 (mark a region and write a request) is on `main`. Goals 3 and 4: `POST /edits` asks the LLM for one patch, checks it with C1 and returns it only if it passes; otherwise it abstains with the reason. A refused patch is repaired up to 3 times (FR17), and a failed LLM call is tried again. The producer chooses the model for each request; with an OpenRouter key this includes Claude, Grok and GPT (FR24, ADR 0018). Quality comes before speed until the team reopens the topic: the 60 s and 4-call limits are not applied (ADR 0017). Nothing is stored. Goal 5: the client lists every changed note, the producer accepts or rejects the edit as a whole, and `POST /exports` writes the sketch as a `.mid` file. Goal 6: the grid colors the bars an edit changes, draws the notes in each cell, and shows a playhead. The browser plays the sketch, the marked bars, and an edit before and after, with simple synths (FR21, Tone.js). A real 104-bar, 9-channel song imports and exports without loss; still open for goals 1 and 5: a live edit on a real sketch, and opening an export in a DAW. The large Gemini Flash models were overloaded today; `gemini-3.5-flash-lite` with medium reasoning passed 12 of 12 live edits on a synthetic sketch in 5–8 s.

Web client (Eden), on `main`: client skeleton (S1-24, #36), app shell and typed API client (S1-15, #37), upload screen (S1-16, #38), track × bar grid (S1-17, #39). Screenshots for slides 6–7 of the 1 Dec deck are in [`deliverables/2026-12-01-alpha-plan/screenshots/`](deliverables/2026-12-01-alpha-plan/screenshots/). How the client depends on the other layers, and what each owner must keep in step, is in [`docs/architecture/web-client-integration.md`](docs/architecture/web-client-integration.md).

The upload endpoint (S1-06, #9) is written against the provisional Score: `POST /sketches` returns the Score, rejects invalid files with the FR25 reason, and checks the deployment access key. Its client contract (header, field, error format, CORS) is settled in [`docs/architecture/web-client-integration.md`](docs/architecture/web-client-integration.md).

The provisional Score contract and type 0/1 MIDI
import are on `main`. The Score still needs agreement in #27 and approval
from all four team members before it is frozen.

Provisional Patch and Rule contracts and the C1 protected-bar check are in the tree (S1-08 #11, S1-09 #12, S1-25 #29, 12 Dec 2026). They are drafts until the contract workshop (#27) and approval by all four members. Contract tests now cover those schemas as well as Score, and CI fails when the generated TypeScript is stale (S1-10 #13). #13 stays open until branch protection on `main` (#7) and the frozen Score (#10) land. The team has a Gemini API key since 29 Dec 2026, and first live calls returned patches in the provisional format; the spike (#17) is still open.

- Review deck: [`deliverables/2026-11-10-requirements-review/`](deliverables/2026-11-10-requirements-review/) (`Co-Hendrix_Requirements_Review.pptx`, posted to Slack on 8 Nov 2026; cover date 10 Nov 2026).
- Markdown extract (stakeholders, UC1–UC4, FR1–FR14, NFRs, risks, Alpha): [`docs/requirements/requirements-review.md`](docs/requirements/requirements-review.md).
- Scope decisions since proposal v2: [`docs/decisions/0001-v1-scope-after-requirements-review.md`](docs/decisions/0001-v1-scope-after-requirements-review.md). Changes made while writing the ARD: ADRs 0002–0012 in [`docs/decisions/`](docs/decisions/) (0002–0004 supersede parts of ADR 0001).
- Where to start the ARD: [`docs/requirements/ard-kickoff.md`](docs/requirements/ard-kickoff.md).

Proposal v2 remains at [`deliverables/2026-11-07-proposal/`](deliverables/2026-11-07-proposal/). Where it and the review differ, the review is later.

## Goals

University software-engineering project: a constraint-verified MIDI agent. The current agreed orientation is the 10 Nov 2026 requirements review.

## Open questions

- Phone numbers are blank (proposal v2 slide 2). Student IDs are in the ARD title block (15 Nov 2026).
- Development LLM is Gemini with a $100 total budget. The key exists (29 Dec 2026); who holds it and the billing is still to be recorded.
- Who pays for the OpenRouter key, and whether it counts toward the $100 budget (ADR 0018).
- New limits for response time and LLM calls (NFR2, NFR5), then the ARD update (ADR 0017).
- The Gemini key is on the free tier: no quota for `gemini-3.1-pro`, and too little for `gemini-3.8-flash` and `gemini-3.5-flash` in the 29 Dec comparison. Whether to turn on billing within the $100 budget is open.
- Owners of the four feature areas (needed before 4 Jan 2027).
- The advisor's requested changes from the previous meeting (slide 13 of the 1 Dec deck).
- Semester B start date (the plan assumes 1 Mar 2027).
- ARD Table 7 is out of date; the real calendar is in the development plan.
- Owners of risks R1–R7 in the ARD risk register are TBD.
- Branch protection on `main` (PRs only, CI green, one non-author approval) and "Automatically delete head branches" need a repository admin (Daniel); until then #7 stays open.
- PRs #31–#33 (S1-03 to S1-05) were merged on 24 Nov without a non-author review; a review after the fact is pending.
- How each deployment gets its own client URL and access key (the client bakes them in at build time; `compose.yaml` covers the local Docker setup only). Listed per owner in [`docs/architecture/web-client-integration.md`](docs/architecture/web-client-integration.md).
- The live Alpha deck (Claude artifact) is private to Eden's account; others see only the 22 Nov source in the repo.
- Patch and Rule are provisional drafts. The contract workshop (#27) still has to agree them. Open points, listed on the schema PR: the locked region's source (Table 9 says the producer sets it; the draft only has `sketch` and `stated_constraint`), whether a bar range must be contiguous, who assigns ids of added notes, and how an accepted patch becomes Score notes (`on_index`, `off_index`, release fields). That last one is a request to Stav; the Score model was not changed.

## Requirements

The ARD and specifications belong in [`docs/requirements/`](docs/requirements/) as the markdown source of truth. The agreed review extract is [`docs/requirements/requirements-review.md`](docs/requirements/requirements-review.md). The ARD draft is [`docs/requirements/ard.md`](docs/requirements/ard.md).

The customer is DJ LIRANO (Liron Goldvaser), producer and DJ (confirmed by the team, 15 Nov 2026; the review deck filed in the repo still prints "[name, organization]"; see ADR 0003).

The ARD changes some review decisions, each noted in the ARD where it applies and recorded as an ADR: verifier fixtures target 100% (0002); the customer is named (0003); no reference to song licensing (0004); constraints stated in words are translated into rules by the LLM (0005); rules are suggested from the sketch, and reference songs are style context sent to the LLM and stored per chat window (0006); several saved chat windows (0007); the producer chooses the LLM model (0008); export is never blocked (0009); "does not learn taste" is stated once, not in the use cases (0010); the risk register has 7 risks, not 10 (0011); the Alpha verifies only protected bars and drops tempo (0012). The tech stack listed in ARD 4.2 is confirmed for development (0013); the ARD text still calls it a planning choice. Development follows method C, a walking skeleton then feature ownership (0014); the development LLM is Gemini with a $100 budget (0015); phase 1 layers are assigned (0016).
