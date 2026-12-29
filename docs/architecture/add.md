# Co-Hendrix — Application Design Document (ADD)

> **Draft status (29 Dec 2026):** Chapters 1 and 2 are a first draft and await team review. Chapters 3–8 are outlines: they say what each section will hold, not the design itself. Points only the team can settle are collected in [Open design questions](#open-design-questions).

**Project:** Co-Hendrix — a verified AI tool that generates and edits multi-track MIDI within the rules you set

**Team:** Oren Kashani · Stav Ronen · Daniel Blanga · Eden Sabika

**Academic advisor:** Dr. Avi Segal

**Customer:** DJ LIRANO (Liron Goldvaser), producer and DJ

**Course:** SE Senior Project, Ben-Gurion University

This document says how Co-Hendrix is built. What it must do is in the [ARD](../requirements/ard.md); requirement numbers (FR, NFR) and use-case numbers (UC1–UC6) are the ARD's.

**Built and planned.** The ADD describes the whole system of version 1.0, but only part of it exists. Each part is marked:

| Mark | Meaning |
| --- | --- |
| **Built** | On `main` on 29 Dec 2026 |
| **In review** | In [pull request 47](https://github.com/danielB464646/CoHendrix/pull/47), not merged on 29 Dec 2026 |
| **Planned** | Required by the ARD, not built yet |

## Contents

1. [Use Cases](#chapter-1--use-cases) — draft
2. [System Architecture](#chapter-2--system-architecture) — draft
3. [Data Model](#chapter-3--data-model) — outline
4. [Behavioral Analysis](#chapter-4--behavioral-analysis) — outline
5. [Object-Oriented Analysis](#chapter-5--object-oriented-analysis) — outline
6. [User Interface Draft](#chapter-6--user-interface-draft) — outline
7. [Testing](#chapter-7--testing) — outline
8. [Task List](#chapter-8--task-list) — outline

---

## Chapter 1 — Use Cases

This chapter revises the use cases of ARD Chapter 2. The six use cases keep their numbers and goals. Two things are new: the steps that UC1–UC4 share are written once, as five shared use cases (S1–S5), and UC5 and UC6 are split into the separate actions the producer takes.

### 1.1 Actors

| Actor | Type | Role |
| --- | --- | --- |
| Producer | Primary, human | Starts every use case. Works alone on their own sketches. |
| LLM provider | Supporting, external service | Returns a proposed patch, or a proposed rule for a constraint stated in words. Its output is never trusted before it is checked. |
| DAW | Supporting, external program | Source of the sketch and destination of the export. No live connection: the producer moves `.mid` files by hand. |

### 1.2 Use-case list

*Table 1.1 — All use cases*

| ID | Use case | Includes | Requirements | State |
| --- | --- | --- | --- | --- |
| UC1 | Edit an existing section, no confirmed rules | S1–S5 | FR1–FR8, FR13, FR17–FR21, FR25 | Built in part: no run record; repair is in review |
| UC2 | Edit an existing section, with confirmed rules | S1–S5 | FR1–FR7, FR9–FR13, FR15, FR17–FR21, FR25 | Planned |
| UC3 | Generate a part in an empty section, no confirmed rules | S1–S5 | As UC1 | As UC1 |
| UC4 | Generate a part in an empty section, with confirmed rules | S1–S5 | As UC2 | Planned |
| S1 | Lock a region | — | FR2, FR25 | Built |
| S2 | Get a verified patch | — | FR3, FR4, FR8, FR12, FR13, FR17, FR18 | Protected-bars check built; repair in review; rule checks and run record planned |
| S3 | Review a patch | — | FR19, FR21 | Built |
| S4 | Accept or reject a patch | — | FR5, FR18 | Built, without the run record |
| S5 | Export the sketch | — | FR6, FR20 | Built |
| UC5 | Set up and confirm rules | UC5.5 | FR9–FR11, FR14–FR16, FR25 | Planned |
| UC5.1 | Attach reference files | — | FR9, FR25 | Planned |
| UC5.2 | Mark drum tracks | — | FR10 (note) | Automatic marking built; changing it planned |
| UC5.3 | State a constraint in words | — | FR15, FR16 | Planned |
| UC5.4 | Enter a chord progression | — | FR14 | Planned |
| UC5.5 | Confirm, edit or reject a rule | — | FR10, FR11 | Planned |
| UC6 | Manage chat windows | — | FR1, FR22–FR26 | Planned |
| UC6.1 | Open a chat window and upload a sketch | — | FR1, FR7, FR22, FR25 | Upload built; windows planned |
| UC6.2 | Switch to another chat window | — | FR22, FR23 | Planned |
| UC6.3 | Replace the sketch | — | FR26 | Planned |
| UC6.4 | Choose the LLM model | — | FR24 | Planned |
| UC6.5 | See the history of requests | — | FR18, FR23 | Planned |
| UC6.6 | Delete a chat window | — | FR23, NFR11 | Planned |

*Figure 1.1 — Use-case diagram: requests*

```mermaid
flowchart LR
    P["Producer"]
    subgraph CH["Co-Hendrix"]
        UC1(["UC1 · Edit,<br/>no confirmed rules"])
        UC2(["UC2 · Edit,<br/>with confirmed rules"])
        UC3(["UC3 · Generate,<br/>no confirmed rules"])
        UC4(["UC4 · Generate,<br/>with confirmed rules"])
        REQ(["Shared request steps"])
        S1(["S1 · Lock a region"])
        S2(["S2 · Get a verified patch"])
        S3(["S3 · Review a patch"])
        S4(["S4 · Accept or reject"])
        S5(["S5 · Export the sketch"])
    end
    L["LLM provider"]
    D["DAW"]
    P --- UC1 & UC2 & UC3 & UC4
    UC1 & UC2 & UC3 & UC4 -. include .-> REQ
    REQ -. include .-> S1 & S2 & S3 & S4 & S5
    S2 --- L
    S5 --- D
```

"Shared request steps" only groups the five include arrows; it is not a use case.

*Figure 1.2 — Use-case diagram: rules and chat windows*

```mermaid
flowchart LR
    P["Producer"]
    subgraph CH["Co-Hendrix"]
        UC5(["UC5 · Set up and<br/>confirm rules"])
        A1(["UC5.1 · Attach reference files"])
        A2(["UC5.2 · Mark drum tracks"])
        A3(["UC5.3 · State a constraint<br/>in words"])
        A4(["UC5.4 · Enter a chord<br/>progression"])
        A5(["UC5.5 · Confirm, edit or<br/>reject a rule"])
        UC6(["UC6 · Manage<br/>chat windows"])
        B1(["UC6.1 · Open a window,<br/>upload a sketch"])
        B2(["UC6.2 · Switch window"])
        B3(["UC6.3 · Replace the sketch"])
        B4(["UC6.4 · Choose the LLM model"])
        B5(["UC6.5 · See the history"])
        B6(["UC6.6 · Delete a window"])
    end
    L["LLM provider"]
    D["DAW"]
    P --- UC5 & UC6
    A1 & A2 & A3 & A4 -. extend .-> UC5
    UC5 -. include .-> A5
    B1 & B2 & B3 & B4 & B5 & B6 -. extend .-> UC6
    A3 --- L
    B1 --- D
    B3 --- D
```

### 1.3 The request use cases (UC1–UC4)

UC1–UC4 run the same five steps: lock a region (S1), get a verified patch (S2), review it (S3), accept or reject it (S4) and, whenever the producer wants the file, export (S5). *Table 1.2* gives everything that differs between them.

**Actors:** Producer; LLM provider; DAW.

**Precondition of all four:** a chat window is open and holds a sketch (UC6.1).

*Table 1.2 — How UC1–UC4 differ*

| | UC1 | UC2 | UC3 | UC4 |
| --- | --- | --- | --- | --- |
| Region before the request | Has notes | Has notes | Empty | Empty |
| Confirmed rules in the window | None | At least one (UC5) | None | At least one (UC5) |
| What the patch does | Adds, removes or changes notes | Same as UC1 | Only adds notes | Only adds notes |
| Checks in S2 | Protected bars | Protected bars and every confirmed rule | Protected bars | Protected bars and every confirmed rule |
| Postcondition, accepted | Only the region changed | Only the region changed; the patch satisfies every confirmed rule | New notes only in the region | New notes only in the region; they satisfy every confirmed rule |
| Postcondition, rejected or abstained | Sketch unchanged | Sketch unchanged | Region still empty | Region still empty |

#### S1 — Lock a region

**Goal:** the producer marks the only tracks and bars that one request may change.

**Preconditions:** a sketch is loaded.

**Main scenario:**

1. The producer drags over cells of the track × bar grid, or picks tracks and a bar range in the form.
2. The client shows the region and its size, and dims every protected bar.

**Alternative flows:**

- **1.a The producer drags past 16 bars or 4 tracks.** The marking stops at the limit, and the limit is shown (FR25, NFR4).
- **1.b The server receives a region that is too large, or not on the sketch.** It refuses the request with the reason, and nothing is sent to the LLM. The server does not rely on the client's check.

**Postcondition:** exactly one region is locked: one set of tracks and one contiguous bar range.

#### S2 — Get a verified patch

**Goal:** turn a request in words into one patch that passed every check, or a clear reason why there is none.

**Preconditions:** a region is locked (S1); no other request is running in this window.

**Main scenario:**

1. The producer writes the request and sends it.
2. The server checks the region against the sketch and the limits.
3. The server builds the prompt: the request, the region, the notes that may change, the surrounding notes as context, and any confirmed rules, chord progression and reference files.
4. The LLM provider returns one patch.
5. The server parses the patch strictly and gives each added note an ID.
6. The server checks that nothing outside the region changes and, in UC2 and UC4, that every confirmed rule holds.
7. The server applies the patch to a copy of the sketch, and confirms that the result can be written as MIDI and read back unchanged.
8. The server records the run and returns the patch, the check results and the patched sketch.

**Alternative flows:**

- **4.a The LLM fails or does not answer in time.** The request abstains with the reason (FR17). *In review:* a failed call, other than a timeout, is first tried again within the same 4 calls and 60 s. This differs from FR17 (question 5).
- **5.a The reply is not a valid patch**, **6.a a check fails**, or **7.a the patch cannot be written as MIDI without changing other notes.** The server sends the exact problem to the LLM and asks for a corrected patch, up to 3 times (FR17). On `main`, the request abstains at once; the repair is in review.
- **6.b The patch passes but changes nothing.** Handled like 5.a. *In review:* so is a patch that would sound the same, such as one that only shortens drum hits.
- **\*.a Three repairs were not enough, or 60 s have passed** (NFR2, NFR5). The request abstains, and the producer sees what failed.

**Postcondition:** a verified patch waits for the producer's decision, or the request abstained. In both cases the sketch has not changed yet.

#### S3 — Review a patch

**Goal:** the producer sees and hears what would change before deciding.

**Preconditions:** a verified patch is waiting (S2).

**Main scenario:**

1. The client lists every note the patch adds, removes or changes, and the result of every check (FR19). *In review:* the grid also colors the changed bars.
2. The producer plays the marked bars before and after the edit, with one bar of context on each side (FR21).

**Alternative flows:**

- **2.a The browser cannot play audio.** The client shows the reason. The list of changes and the decision still work.

**Postcondition:** nothing has changed; the patch still waits for a decision.

#### S4 — Accept or reject a patch

**Goal:** the producer decides on the patch as a whole (FR5).

**Preconditions:** a verified patch is waiting.

**Main scenario:**

1. The producer accepts the patch.
2. The patched sketch becomes the sketch of the window.
3. The run record gets the outcome "accepted".

**Alternative flows:**

- **1.a The producer rejects the patch.** The sketch stays as it was, the outcome is "rejected", and the producer may ask again for the same region.
- **1.b The producer replaces the sketch while a patch is waiting (UC6.3).** The patch is discarded (FR26).

**Postcondition:** no patch is waiting. An accepted patch cannot be undone in Co-Hendrix (ARD 4.3).

#### S5 — Export the sketch

**Goal:** the producer gets the sketch, with every accepted patch, as a `.mid` file.

**Preconditions:** a sketch is loaded. No patch has to be accepted first.

**Main scenario:**

1. The producer asks for the export.
2. The server writes the sketch as a standard MIDI file, and the browser downloads it.
3. The producer opens the file in the DAW and continues there (FR6).

**Alternative flows:**

- **2.a The sketch cannot be written as MIDI.** The producer sees the reason and no file is downloaded. S2 step 7 is there so that an accepted patch never causes this.

**Postcondition:** the sketch is unchanged. Export is never blocked by a rule ([ADR 0009](../decisions/0009-export-never-blocked.md)).

### 1.4 The rule use cases (UC5)

UC5 prepares the rules that UC2 and UC4 check. Its parts can be done in any order and repeated. Rules belong to one chat window and stay active in it.

**Actors:** Producer; LLM provider (UC5.3 only).

**Precondition of all parts:** a chat window is open and holds a sketch.

**Postcondition of UC5:** the active rules of the window are exactly the rules the producer confirmed.

#### UC5.1 — Attach reference files

1. The producer attaches 1–10 `.mid` files of songs they like.
2. The server checks each file and stores it with the window, as style context for the LLM. Reference files never create rules ([ADR 0006](../decisions/0006-rules-from-sketch-references-as-style-context.md)).

- **2.a A file is not valid MIDI, or there would be more than 10.** That file is refused with the reason; files already accepted are kept.

#### UC5.2 — Mark drum tracks

1. On import, the server marks tracks on MIDI channel 10 as drum tracks.
2. The producer marks or unmarks any track.
3. The server suggests key, pitch range and rhythm grid again: drum tracks have no key and no range rule.

#### UC5.3 — State a constraint in words

1. The producer writes a constraint, for example "keep the bass below C3".
2. The LLM translates it into a rule of a type Co-Hendrix can check.
3. The server checks in code that the result is a well-formed rule.
4. The client shows the rule in plain terms, and the producer decides on it (UC5.5).

- **2.a No checkable rule type fits.** The producer is told that the constraint goes to the LLM as guidance only and is marked "not verified" (FR16).
- **2.b The LLM fails, or 3.a returns something that is not a rule.** No rule is created, and the producer is told so.

#### UC5.4 — Enter a chord progression

1. The producer types a chord progression.
2. The server stores it with the window and adds it to the prompt of every request. It is guidance only and is never checked (FR14).

#### UC5.5 — Confirm, edit or reject a rule

1. The client shows each suggested or stated rule in plain terms. When the tracks share no common key, it shows the 3 most likely keys.
2. The producer confirms the rule, changes its value and confirms it, or rejects it.
3. A confirmed rule is active from the next request in this window.

- **2.a Every rule is rejected.** Later requests run as UC1 or UC3.

### 1.5 The chat-window use cases (UC6)

A chat window holds one sketch, its reference files, rules, chord progression, LLM model and history. Windows do not affect each other.

**Actors:** Producer; DAW (source of the sketch).

#### UC6.1 — Open a chat window and upload a sketch

1. The producer opens a new window and uploads a `.mid` file.
2. The server imports it and returns the sketch.
3. The client shows the track × bar grid.

- **2.a The file is not a valid type 0 or type 1 MIDI file, or its time signature changes.** The server refuses it with the reason, and the window stays empty.
- **2.b The file is larger than the upload limit** (2 MiB by default, a server setting). It is refused with the limit.

#### UC6.2 — Switch to another chat window

1. The producer picks a window from the list.
2. The client shows its sketch, rules, model, history and any waiting patch as they were left.

- **1.a A request is still running in the window being left.** It continues, and its result is waiting on return.

#### UC6.3 — Replace the sketch

1. The producer uploads a new version of the sketch, for example after editing in the DAW.
2. It replaces the sketch. Reference files, confirmed rules, chord progression, model and history stay.
3. A waiting patch is discarded. Confirmed rules are not re-checked against the new notes.

- **1.a The file is refused** (as in UC6.1). The old sketch stays.

#### UC6.4 — Choose the LLM model

1. The producer picks a model from the list of supported models.
2. The next request uses it. Past run records keep the model they used.

- **1.a A request is running in the window.** The model cannot be changed until it ends.

#### UC6.5 — See the history of requests

1. The client lists the window's past requests: what was asked, the outcome, and which checks failed.

#### UC6.6 — Delete a chat window

1. The producer deletes a window, and the client asks for confirmation.
2. The server deletes the window with its sketches, reference files, rules and run records. Other windows are not affected.

- **1.a The producer does not confirm.** Nothing is deleted.

### 1.6 What changed since the ARD

| Change | Why |
| --- | --- |
| The steps UC1–UC4 share are written once (S1–S5) | The ARD repeated the same flow four times |
| UC5 and UC6 are split into parts | Each part is a separate action that needs its own sequence diagram and tests |
| S2 checks that a patch survives MIDI export and import (7.a) | Two overlapping notes of one pitch could cut a protected note short in the exported file |
| S2 handles a patch that changes nothing (6.b) | Found while building the edit flow |
| Upload size limit (UC6.1, 2.b) | Protects the server; not in the ARD |
| *In review:* a failed LLM call is tried again (S2, 4.a), and an edit that would not be heard is refused (S2, 6.b) | Found when the team tried the app on 29 Dec 2026 |

---

## Chapter 2 — System Architecture

### 2.1 Overview

Co-Hendrix is a web application with three parts of its own: a client that runs in the producer's browser, a server that does all the work on the music, and a database. The LLM provider is outside the system.

One idea shapes the design: **the LLM proposes, our code decides.** The LLM is reached from one place only, its reply is treated as untrusted input, and a patch that did not pass the verifier is never returned to the client as a result.

*Figure 2.1 — Deployment diagram*

```mermaid
flowchart LR
    subgraph PC["Producer's computer"]
        DAW["DAW"]
        FILES[(".mid files")]
        subgraph BR["Desktop browser"]
            APP["Web client<br/>React, TypeScript, Tone.js"]
        end
        DAW <-->|"export, open"| FILES
        FILES <-->|"upload, download"| APP
    end
    subgraph HOST["Co-Hendrix deployment (Docker Compose)"]
        NG["Container: client<br/>nginx, port 8080<br/>static files only"]
        API["Container: server<br/>FastAPI, port 8000"]
        DB[("Container: db<br/>PostgreSQL 17, port 5432")]
        API -.->|"planned"| DB
    end
    LLM["LLM provider<br/>Gemini API in development"]
    NG -->|"HTML, JavaScript, CSS"| APP
    APP <-->|"HTTP: JSON and MIDI,<br/>X-Access-Key"| API
    API <-->|"HTTPS, through LiteLLM"| LLM
```

The database container starts with the others today, but the server does not use it yet (dashed line).

Each producer gets a separate deployment, reached through a private link and protected by an access key (NFR17). There are no user accounts. Today the system runs with Docker Compose on a developer's computer; where the hosted deployment will run is open (question 3).

### 2.2 Components and what each one does

*Figure 2.2 — Components*

```mermaid
flowchart TB
    subgraph CLIENT["Web client"]
        PAGES["Screens<br/>upload, grid"]
        GRID["Grid<br/>region, request, result"]
        AUDIO["Playback"]
        APIC["API client"]
        PAGES --> GRID
        PAGES --> AUDIO
        PAGES --> APIC
    end
    subgraph SERVER["Server"]
        ROUTES["API routes<br/>and access key"]
        EDIT["Edit service"]
        MIDI["MIDI import, export<br/>and patching"]
        VER["Verifier"]
        GW["LLM gateway"]
        RULES["Rule service<br/>(planned)"]
        STORE["Storage<br/>(planned)"]
        ROUTES --> EDIT
        ROUTES --> MIDI
        ROUTES -.-> RULES
        ROUTES -.-> STORE
        EDIT --> MIDI
        EDIT --> VER
        EDIT --> GW
        RULES -.-> GW
    end
    DB[("PostgreSQL")]
    LLM["LLM provider"]
    APIC --> ROUTES
    GW --> LLM
    STORE -.-> DB
```

Dashed arrows lead to or from planned parts. All components also use the shared Score, Patch and Rule formats (`src/contracts/`), which are left out of the figure.

*Table 2.1 — Client components*

| Component | What it does | Code | State |
| --- | --- | --- | --- |
| Screens | Upload screen and grid screen; hold the current sketch in memory | `src/client/src/pages/` | Built |
| Grid | Shows the sketch as tracks × bars; marks the region; takes the request; lists the changes for review | `src/client/src/grid/` | Built |
| Playback | Plays the sketch, the marked bars, and an edit before and after | `src/client/src/audio/` | Built |
| API client | The only code that calls the server; adds the access key; turns refusals into messages | `src/client/src/api/` | Built |
| Chat windows, rules and history screens | UC5 and UC6 | — | Planned |

*Table 2.2 — Server components*

| Component | What it does | Code | State |
| --- | --- | --- | --- |
| API routes | HTTP endpoints; check the access key on every route except `/health` | `src/server/cohendrix/api/` | Built |
| Edit service | Runs one request: region check, prompt, LLM call, parsing, checks, result or abstain | `src/server/cohendrix/edit.py` | Built; repair in review |
| MIDI import | Turns a `.mid` file into a Score, or refuses it with a reason | `src/server/cohendrix/midi_import.py` | Built |
| MIDI export | Turns a Score into a `.mid` file; compares two Scores as music | `src/server/cohendrix/midi_export.py` | Built |
| Patching | Applies a patch to a Score and returns a new Score | `src/server/cohendrix/patching.py` | Built |
| Verifier | Checks a patch in plain code, with no LLM: protected bars (C1); key, range and rhythm grid (C2–C4) | `src/server/cohendrix/verifier/` | C1 built; C2–C4 planned |
| LLM gateway | The one way to reach an LLM, behind one interface: LiteLLM for real models, a mock for tests | `src/server/cohendrix/llm/` | Built |
| Contracts | Pydantic models of Score, Patch and Rule; JSON Schema and TypeScript types are generated from them | `src/server/cohendrix/schemas/`, `src/contracts/` | Built, provisional |
| Rule service | Suggests rules from the sketch; translates stated constraints through the LLM gateway | — | Planned |
| Storage | Chat windows, sketch versions, reference files, rules and run records | — | Planned |
| Template composer | Fallback when LLM patches fail too often (ARD risk R1); its patches are verified like any other | — | Planned |

**Why this division**

- **Verification runs on the server.** The guarantee cannot depend on code the browser could skip.
- **The LLM is behind one interface.** The provider or model can change without touching the verifier (NFR14), and automated tests never call a real model.
- **Playback runs in the client.** The notes are already there, so the server never has to produce audio.
- **Types are generated, not copied.** The client and server cannot drift apart without CI failing.

### 2.3 Interfaces between components

*Table 2.3 — HTTP API, as built*

| Endpoint | Takes | Returns | Refusals |
| --- | --- | --- | --- |
| `GET /health` | — | Status and version | — |
| `POST /sketches` | A `.mid` file (form field `file`) | Score (JSON) | 413 too large; 422 not a supported MIDI file |
| `POST /edits` | Score, region and request text (JSON) | A verified patch with the patched Score, or an abstain with the reason | 422 region too large or not on the sketch |
| `POST /exports` | Score (JSON) | `.mid` file | 422 the Score cannot be written as MIDI |

Every route except `/health` also answers 401 when the access key is missing or wrong, and 503 when the server has no key configured. An abstain is a normal result (status 200), not an error.

The client sends the whole Score with each request because the server stores nothing yet. Once storage exists, a request will name a chat window instead, and the server will use its own copy of the sketch. The endpoints for UC5 and UC6 will be designed together with the database (3.3).

### 2.4 Where the files live

*Table 2.4 — Files and data on each machine*

| File or data | Machine | Kept for how long |
| --- | --- | --- |
| The producer's original `.mid` files and exports | Producer's computer | Managed by the producer |
| Client files (HTML, JavaScript, CSS) | Built into the client container; run in the browser | Until the next deployment |
| Current sketch (Score) and waiting patch, today | Browser memory | Lost when the page is reloaded |
| Uploaded `.mid` file, today | Server memory | Only while the upload is handled |
| Chat windows, sketch versions, reference files, rules, run records (planned) | Database, `db-data` volume on the deployment host | Until the producer deletes the window (NFR11) |
| LLM key and database password | `.env` file on the deployment host, read as environment variables | Never sent to the browser (NFR12) |
| Access key | `.env` on the host, and also inside the built client files | Until the next build |
| Score, Patch and Rule schemas | Repository; the server's models are the source | Versioned in Git |
| Notes, request text and track names in a prompt | LLM provider | Set by the provider's terms |

### 2.5 Technologies

The stack was chosen in [ADR 0013](../decisions/0013-tech-stack-as-in-ard.md).

| Part | Technology | State |
| --- | --- | --- |
| Web client | React, TypeScript, Vite; Tone.js for playback | In use |
| Server | Python 3.13, FastAPI, Pydantic | In use |
| MIDI reading and writing | mido | In use |
| MIDI and key analysis | pretty_midi, music21 | Chosen; not used yet |
| Database | PostgreSQL 17 | Container runs; not used yet |
| LLM access | LiteLLM; Gemini in development ([ADR 0015](../decisions/0015-gemini-development-llm-budget.md)) | In use |
| Packaging and CI | Docker Compose; GitHub Actions | In use |

### 2.6 Known limits of the current design

- **The access key can be read by anyone who can open the client.** It is built into the client's JavaScript, so in practice the private link is what protects a deployment. See question 4.
- **Each deployment needs its own client build,** because the server address and the access key are fixed at build time.
- **Traffic between the browser and the server is plain HTTP** in the Docker Compose setup. A hosted deployment needs HTTPS in front of it.
- **Nothing is saved yet.** Reloading the page loses the sketch.

---

## Chapter 3 — Data Model

*Outline.*

### 3.1 Description of data objects

- Class diagram, attributes only, of the three shared formats: **Score** (tracks, notes, tempo and other MIDI events), **Patch** (region, added, removed and changed notes) and **Rule** (key, pitch range, rhythm grid, locked region).
- A table of attributes with type, unit and allowed values for each object.
- How musical time is stored: exact fractions of a quarter note, not floating-point seconds.
- **Source:** `src/server/cohendrix/schemas/`. **Depends on:** freezing the three formats (question 1).

### 3.2 Data object relationships

- Class diagram of the main relationships: a chat window has sketch versions, rules, reference files and run records; a run record has a region, the LLM's patches and the check results.

### 3.3 Databases

- ERD, tables with field types, and the main transactions with the tables each one changes.
- What the ARD requires us to store, as the starting point for the design:

| Data | Required by |
| --- | --- |
| Chat window: name, chosen model, chord progression | FR14, FR22–FR24 |
| Sketch versions | FR26, NFR9 |
| Reference files | FR9, NFR11 |
| Rules with status and source; constraints kept as guidance | FR10, FR11, FR15, FR16 |
| Run record: request, region, active rules, model, sketch version, outcome, timings | FR18, NFR1, NFR2 |
| Each patch the LLM returned, and the result of each check | FR18, NFR9 |

- Main transactions to describe: upload or replace a sketch, confirm a rule, run a request, accept a patch, delete a window.
- **Depends on:** question 2.

---

## Chapter 4 — Behavioral Analysis

*Outline.*

### 4.1 Sequence diagrams

- One diagram per use case, between the components of Chapter 2, with the method called on each arrow. UC1–UC4 share one diagram for S1–S5.
- Order of work: S1–S5 first, because the code exists; then UC6; then UC5.

### 4.2 Events

- A table of event, trigger and system response, starting from the events in ARD 1.6.3.

### 4.3 States

- State diagram of **one request**: written, waiting for the LLM, checking, repairing, waiting for a decision, accepted, rejected, abstained.
- State diagram of **a rule**: suggested, confirmed, rejected.
- State of **a chat window**: empty, ready, request running, patch waiting.

---

## Chapter 5 — Object-Oriented Analysis

*Outline.*

### 5.1 Class diagrams

- One diagram per server package and one for the client, with attributes, operations and relations.
- Much of the server is functions in modules, not classes. The diagrams will show such a module as a class marked «module», so that they match the code.
- Design patterns to name where they are really used, for example the LLM gateway: one interface (strategy) with a real and a mock version, picked by a factory function.

### 5.2 Class descriptions

- For each main class or module: its responsibility, then pre-conditions, post-conditions and invariants of its main operations.
- Start with the operations the guarantee rests on: `check_protected_bars`, `apply_patch`, `import_midi`, `export_midi`, `request_edit`.
- Main invariant, to be written in OCL: every note outside the region is the same before and after an accepted patch.

### 5.3 Packages

- Package diagram of the server and client packages, with their dependencies.

### 5.4 Unit testing

- For each operation in 5.2, a table of case, type (success, failure or boundary) and expected result, with the name of the automated test where one exists.
- Properties rather than single examples: the 10,000 random patches (NFR6) and the mutants of each check (NFR7).

---

## Chapter 6 — User Interface Draft

*Outline.*

- Screens that exist, with screenshots: upload; grid with region, request, result and export.
- Screens to draw: chat-window list, rules, model choice, history.
- For each screen: its inputs, its outputs, and the use cases it serves.

---

## Chapter 7 — Testing

*Outline.*

- **Non-functional requirements:** one row for each of NFR1–NFR17 with the steps of the test, the expected result and the actual result. Where a test has not been run, the row says so.
- **Tests per subsystem:** MIDI, verifier, edit service, LLM gateway, API and client, each with steps, expected and actual results. **Source:** `tests/server/` and the client's `*.test.ts` files.
- **End-to-end:** the producer's full flow with the mock LLM, and live runs with a real model, reported separately.
- **Manual checks:** opening an export in Ableton Live, FL Studio and Logic Pro (NFR15).

---

## Chapter 8 — Task List

*Outline. This chapter is not in the course template.*

- A short table of milestones, dates and owners, taken from the [development plan](../planning/development-plan.md), which stays the living version.

---

## Open design questions

The team needs to settle these before the chapters that depend on them can be finished.

| # | Question | Blocks |
| --- | --- | --- |
| 1 | Are the Score, Patch and Rule formats agreed and frozen? They are provisional until the contract workshop ([issue 27](https://github.com/danielB464646/CoHendrix/issues/27)). | 3.1, 5.1, 5.2 |
| 2 | How is a sketch stored: as one JSON document per version, or as separate rows for tracks and notes? | 3.3 |
| 3 | Where does the hosted deployment run, and what provides HTTPS? | 2.1, 2.6, Chapter 7 (NFR17) |
| 4 | Is a private link enough, or should the producer type the access key instead of it being built into the client? | 2.6, Chapter 6, Chapter 7 (NFR17) |
| 5 | When an LLM call fails, do we abstain at once, as FR17 says, or try again first, as pull request 47 does? If we try again, the ARD needs an update. | 1.3 (S2), 4.3 |
