# Co-Hendrix — Application Design Document (ADD)

**Project:** Co-Hendrix — a verified AI tool that generates and edits multi-track MIDI within the rules you set

**Team:** Oren Kashani (328271762) · Stav Ronen (207458571) · Daniel Blanga (336182621) · Eden Sabika (208573162)

**Academic advisor:** Dr. Avi Segal · **Customer:** DJ LIRANO (Liron Goldvaser), producer and DJ

**Course:** SE Senior Project, Ben-Gurion University · Iteration 1, January 2027

---

## About this document

This is the second document of the project. The [ARD](../requirements/ard.md) says **what** Co-Hendrix must do. This one says **how** it is built. Requirement numbers (FR, NFR) and use cases (UC) are the ones in the ARD.

It describes the whole of version 1.0, not only what runs today. Every part carries one of two marks:

- **Built** — in the code on `main` on 1 January 2027, and tested in CI.
- **Planned (M3–M5)** — designed here and not written yet. M3 ends on 28 February 2027, M4 is March and M5 is April (ARD, Table 7).

The chapters follow the course template. No chapter is left out. Two things differ:

- Use cases are summarised in a few lines, not repeated. Each one links to its full text in the ARD.
- Most of our server logic is functions that take a value and return a new one, not objects that change. Chapter 5 therefore describes modules next to classes. It explains why in 5.1.

**Words used here.** A *sketch* is the producer's MIDI file. A *region* is the tracks and bars one request may change; everything else is *protected*. A *patch* is the change the LLM proposes. To *abstain* is to apply nothing and say why. A *run* is one request with everything that happened to it. The full glossary is in the ARD, Appendix D.

---

## Chapter 1 — Use Cases

The producer is the only user. There are six use cases. UC1 to UC4 are one flow with two differences: whether the region already has notes, and whether rules were confirmed.

*Table 1 — Use cases and their state*

| Use case | State | Full text |
| --- | --- | --- |
| UC1 · Edit an existing section, no rules | Built | [ARD 2.2, UC1](../requirements/ard.md#uc1--edit-an-existing-section-no-confirmed-rules) |
| UC2 · Edit an existing section, with rules | Planned (M3) | [ARD 2.2, UC2](../requirements/ard.md#uc2--edit-an-existing-section-with-confirmed-rules) |
| UC3 · Generate a part in an empty section, no rules | Built | [ARD 2.2, UC3](../requirements/ard.md#uc3--generate-a-part-in-an-empty-section-no-confirmed-rules) |
| UC4 · Generate a part in an empty section, with rules | Planned (M3) | [ARD 2.2, UC4](../requirements/ard.md#uc4--generate-a-part-in-an-empty-section-with-confirmed-rules) |
| UC5 · Set up and confirm rules | Planned (M3; words, chords and reference files in M4) | [ARD 2.2, UC5](../requirements/ard.md#uc5--set-up-and-confirm-rules) |
| UC6 · Manage chat windows | Planned (M5) | [ARD 2.2, UC6](../requirements/ard.md#uc6--manage-chat-windows) |

**UC1, edit.** The producer uploads a sketch, marks bars that have notes, and writes what should change. The LLM proposes one patch. Code checks that nothing outside the region changed. The producer hears before and after, accepts or rejects the patch as a whole, and exports the file to the DAW. If a check still fails after 3 repairs, nothing is applied.

**UC2, edit with rules.** UC1, with one more condition: the patch must also satisfy every rule the producer confirmed. For example, "play more notes in the bass" must stay in A minor. A note outside the key goes back to the LLM with its bar.

**UC3, generate.** The marked bars are empty, for example a track with no bass yet. The patch only adds notes. The checks and the decision are those of UC1.

**UC4, generate with rules.** UC3, with the rules of UC2.

**UC5, set up rules.** The system suggests a key, a range for each track and a rhythm grid, all calculated from the sketch. The producer can add a constraint in words, such as "keep the bass below C3". The LLM translates it into a rule, or it is marked as guidance that is not checked. No rule is active until the producer confirms it.

**UC6, chat windows.** The producer keeps several sketches open, each in its own saved window with its rules, model and history. They can switch between windows, upload a new version of a sketch, and delete a window with everything in it.

**What changed since the first ARD.** Building the Alpha added two flows to UC1–UC4:

- **The LLM fails (4.a).** A call that returns an error is tried again. The request stops after 8 such calls, after one call of more than 5 minutes, or when the provider refuses.
- **The producer cancels (4.b, FR27).** No further LLM call is made, and nothing is applied.

**What the Alpha does without chat windows.** UC1 and UC3 start from "a sketch in a chat window". Until M5 there is one unsaved window: the sketch lives in the browser page and is lost when the page is reloaded.

---

## Chapter 2 — System Architecture

### 2.1 Parts and where they run

*Figure 1 — Deployment*

```mermaid
flowchart TB
    subgraph PC["Producer's computer"]
        DAW["DAW"]
        B["Browser<br/>React client, Tone.js"]
    end
    subgraph H["Server machine, Docker Compose"]
        N["client container<br/>nginx, static files, port 8080"]
        S["server container<br/>FastAPI, port 8000"]
        D[("db container<br/>PostgreSQL 17")]
    end
    subgraph X["Outside services"]
        G["Google Gemini"]
        O["OpenRouter"]
        M["Claude, GPT, Grok<br/>and others"]
    end
    DAW -- ".mid file" --> B
    B -- "exported .mid" --> DAW
    N -- "page, scripts, sounds" --> B
    B -- "HTTP, JSON, access key" --> S
    S -- "SQL" --> D
    S -- "HTTPS, API key" --> G
    S -- "HTTPS, API key" --> O
    O --> M
```

Each producer gets a separate deployment of the three containers, so there are no user accounts (NFR17). Today they run on a developer's computer. Hosting for the customer comes before the acceptance demo in M5.

*Table 2 — What each part does*

| Part | Does | Does not |
| --- | --- | --- |
| Client (Built) | Uploads the sketch, draws tracks × bars, marks the region, shows the change, plays before and after, sends the decision, saves the exported file | Check rules, call the LLM, or hold an LLM key |
| Server (Built) | Reads and writes MIDI, builds the prompt, calls the LLM, checks every patch, asks for repairs, makes the edited copy, records the run | Trust the LLM, or change a sketch without the producer's decision |
| Database (Built) | Keeps runs. From M5 also chat windows, rules and reference files | Hold keys or passwords of the providers |
| LLM provider (outside) | Proposes a patch as text | See anything except the prompt |

### 2.2 Where the data lives

*Table 3 — Location of files and data*

| Data | Where | How long |
| --- | --- | --- |
| The original `.mid` file | On the producer's disk. The server reads it in memory and does not save the file | One request |
| The sketch being edited | Built: memory of the browser page. Planned (M5): table `chat_windows` | Until reload / until the window is deleted |
| Runs, each with its own copy of the sketch | Table `runs` in PostgreSQL | Until deleted |
| Prompt | Sent to the LLM provider. It holds the request, the region, and the notes of the region and of 4 bars on each side | By the provider's policy |
| LLM API keys, database password | Environment of the server container (`.env`, never in Git) | – |
| Access key of the deployment | Environment of the server, and inside the client's script files | – |
| Recorded sounds for playback | Static files of the client | – |

The client's script files contain the access key, so anyone who can open the client's address can use the deployment. This is the private link of NFR17: the address itself must stay private.

### 2.3 The main idea: the LLM proposes, code decides

*Figure 2 — Components of the server and the path of a request*

```mermaid
flowchart TB
    API["api<br/>HTTP routes, access key"]
    RUNS["runs<br/>record a request, replay it"]
    EDIT["edit<br/>prompt, repair loop, abstain"]
    LLM["llm<br/>gateway to any model"]
    VER["verifier<br/>C1 built, C2–C4 planned"]
    PATCH["patching<br/>apply a patch to a Score"]
    MIDI["midi_import, midi_export"]
    KEYS["keys<br/>key estimate; rules planned"]
    STORE["run_store<br/>PostgreSQL"]
    SCH["schemas<br/>Score, Patch, Rule, Run"]
    API --> RUNS --> EDIT
    API --> MIDI
    API --> KEYS
    API --> STORE
    RUNS --> STORE
    EDIT --> LLM
    EDIT --> VER
    EDIT --> PATCH
    EDIT --> MIDI
    VER --> SCH
    PATCH --> SCH
    MIDI --> SCH
```

An LLM can return anything: text that is not JSON, notes outside the region, or a file no DAW can play. So its answer never touches the sketch. It is parsed into a strict format, checked by our own code, and applied to a copy. Only a copy that passed every check is shown.

### 2.4 Design decisions behind what is built

*Table 4 — Main decisions. Each has a record in [`docs/decisions/`](../decisions/)*

| Decision | Why | What we gave up |
| --- | --- | --- |
| The LLM returns a **patch**, not a new file | We can check exactly what changes, and protected notes are never rewritten | The LLM must use our format. Repairs handle its mistakes |
| Time is an **exact fraction** of a quarter note | No rounding. Triplets and any file resolution stay exact, so "unchanged" means identical | More verbose than a decimal number |
| Checks are **plain code** with no LLM | The same input always gives the same verdict, so the guarantee can be tested (NFR7, NFR9) | Only rules we can compute are guaranteed |
| One **gateway** in front of every LLM | Changing a model is one line (NFR14). CI uses a mock and costs nothing | We use only what all providers share |
| The **limit is per LLM call**, 5 minutes (ADR 0019) | Good models can think for minutes, and the producer can cancel | No promise on the total time yet |
| **PostgreSQL**, with the large parts of a run as JSON | One database for runs now and windows later. A run is written and read as a whole | No SQL queries inside a patch |
| The client sends the **whole sketch** with each request | The server needs no session in the Alpha | More traffic. Replaced in M5 |

### 2.5 Design decisions for the planned parts

The ARD leaves these open. This is the design we propose, and what we considered instead.

*Table 5 — Decisions for version 1.0*

| No. | Decision | Why, and the alternative |
| --- | --- | --- |
| P1 | From M5 the **server owns the sketch** of a window. Accepting an edit changes the run and the window in one transaction | With the sketch in the browser, a reload or a second tab could lose or overwrite an accepted edit |
| P2 | A window keeps **only its current sketch**. Every run keeps a copy of the sketch it started from | Runs can be replayed on their own (NFR9). A table of sketch versions is needed only if undo (EXT3) is chosen |
| P3 | **One running request per window.** Different windows may run at the same time | FR24 already assumes it. Two edits of one sketch could contradict each other |
| P4 | Uploading a new version marks a waiting edit as **rejected** | FR26 says it is discarded. A separate status would add a case to every screen and report |
| P5 | In M3, before windows exist, the client sends the **confirmed rules** with each request, as it does with the sketch | Rules can be used before windows are ready. The `runs` table already has a column for them |
| P6 | Every check returns the **same result type**, and the checks are kept in one list | The repair loop and the screen then need no change for a new rule type (EXT1) |
| P7 | The template composer is **offered** after an abstain, and never used silently | The producer should know that the notes did not come from the LLM |
| P8 | A drum mark is stored in the sketch (`is_drum`). A new upload starts again from channel 10 | The field already exists. Matching old marks to a changed file could mark the wrong track |
| P9 | When the server starts, runs still marked *running* become **failed** | They were cut off by a stop, and would block their window because of P3 |
| P10 | Reference files and chords go into the **prompt only**: chords as the producer wrote them, and an excerpt of the notes of each file | The ARD says they are guidance, not rules. How long an excerpt may be is measured in M4, because it adds cost to every request |

---

## Chapter 3 — Data Model

### 3.1 Data objects

All objects are Pydantic models. They refuse unknown fields, do not convert types, and cannot be changed after they are made. Score, Patch and Rule are **frozen contracts**: all four team members must approve a change ([contracts.md](contracts.md)). The TypeScript types of the client are generated from them, and CI fails when they differ.

*Figure 3 — The sketch and the patch (Built)*

```mermaid
classDiagram
    direction LR
    class Score {
        midi_type: 0 or 1
        source_track_count: int
        time_signature: TimeSignature
        duration: MusicalTime
        bar_count: int
    }
    class Track {
        id: str
        name: str
        source_track: int
        channel: 1..16
        is_drum: bool
    }
    class Note {
        id: str
        track_id: str
        pitch: 0..127
        velocity: 1..127
        start: MusicalTime
        end: MusicalTime
    }
    class MidiEvent {
        source_track: int
        event_index: int
        time: MusicalTime
        type: str
        message_hex: str
    }
    class TempoEvent {
        time: MusicalTime
        microseconds_per_quarter: int
    }
    class Patch {
        removed: note ids
    }
    class AddedNote {
        id, track_id
        pitch, velocity
        start, end
    }
    class ChangedNote {
        note_id
        pitch, velocity
        start, end
    }
    class LockedRegion {
        track_ids: list of str
        start_bar: int
        end_bar: int
    }
    Score "1" *-- "*" Track
    Score "1" *-- "*" Note
    Score "1" *-- "*" MidiEvent
    Score "1" *-- "*" TempoEvent
    Note "*" --> "1" Track : track_id
    Patch "1" *-- "1" LockedRegion
    Patch "1" *-- "*" AddedNote
    Patch "1" *-- "*" ChangedNote
    ChangedNote "*" --> "1" Note : note_id
    LockedRegion "*" --> "1..*" Track : track_ids
```

*Table 6 — Main attributes*

| Object | Meaning | Attributes that need an explanation |
| --- | --- | --- |
| **MusicalTime** | A position in quarter notes from the start | `numerator` / `denominator`. 35/2 is 17.5. Does not depend on the resolution of the file |
| **Score** | The sketch after import | `bar_count` is calculated and must match. Events that are not notes are kept as bytes, so export writes them back unchanged |
| **Track** | One channel of one track in the file | A type 0 file holds several channels in one track, so `source_track` and `channel` together are unique |
| **Note** | One note | Also holds `on_index`, `off_index`, `release_velocity` and `release_as_note_on`, which only export needs |
| **LockedRegion** | What one request may change | One range of bars, first and last included. Bars count from 1 |
| **Patch** | The proposed change | A note id appears in only one of `added`, `removed` and `changed`. There is no field for tempo, pedal or instrument, so a patch cannot touch them |

*Figure 4 — Rules (frozen; used from M3)*

```mermaid
classDiagram
    direction TB
    class Rule {
        <<union by type>>
        id: str
        status: suggested, confirmed or rejected
        source: producer, sketch or stated_constraint
    }
    class LockedRegionRule {
        track_ids, start_bar, end_bar
        status is always confirmed
    }
    class KeyRule {
        name: str
        pitch_classes: set of 0..11
    }
    class PitchRangeRule {
        track_id: str
        lowest: 0..127
        highest: 0..127
    }
    class RhythmGridRule {
        step: MusicalTime
    }
    Rule <|-- LockedRegionRule
    Rule <|-- KeyRule
    Rule <|-- PitchRangeRule
    Rule <|-- RhythmGridRule
```

*Figure 5 — A request and its run (Built)*

```mermaid
classDiagram
    direction LR
    class EditRequest {
        text: 1..2000 characters
        model: str or none
    }
    class EditResult {
        outcome: verified or abstained
        reason: str or none
        model: str or none
    }
    class C1Result {
        verdict: pass or fail
    }
    class C1Violation {
        note_id, track_id, bar
        reason: str
    }
    class Run {
        id: uuid
        created_at, decided_at
        status: RunStatus
        duration_s: float
    }
    class Attempt {
        reply: str or none
        error: error, timeout or refused
        problem: str or none
        prompt_tokens, completion_tokens
        cost_usd, latency_s, processing_s
    }
    Run "1" *-- "1" EditRequest
    Run "1" *-- "0..1" EditResult
    Run "1" *-- "*" Attempt : one per LLM call
    Run "1" *-- "*" Rule : confirmed
    EditRequest *-- "1" Score
    EditRequest *-- "1" LockedRegion
    EditResult *-- "0..1" Patch
    EditResult *-- "0..1" Score : after the patch
    EditResult *-- "0..1" C1Result
    Attempt *-- "0..1" C1Result
    C1Result *-- "*" C1Violation
```

`EditResult` cannot hold a patch that failed: a *verified* result needs a patch, its Score and a passing check, and an *abstained* result has a reason and no patch. The constructor refuses anything else. `EditRequest`, `EditResult` and `Run` are not frozen. In M3, `EditRequest` gets the confirmed rules, and `C1Result` becomes one of a list of check results (P5, P6).

### 3.2 Relationships

- A **Score** is made of its tracks, notes and events. They have no life of their own.
- A **Patch** has meaning only together with the Score it was made for, because it names notes by id.
- A **Run** is complete on its own: it holds the Score, region, rules and every LLM answer. This is what makes a replay possible (NFR9).
- Planned (M5): a **chat window** owns its runs, rules, constraints and reference files. Deleting it deletes all of them (NFR11).

### 3.3 Database

*Figure 6 — Entities and relations. `RUNS` is built without `window_id`; the rest is planned (M5)*

```mermaid
erDiagram
    CHAT_WINDOWS ||--o{ RUNS : "has"
    CHAT_WINDOWS ||--o{ RULES : "has"
    CHAT_WINDOWS ||--o{ CONSTRAINTS : "has"
    CHAT_WINDOWS ||--o{ REFERENCE_FILES : "has up to 10"
    CONSTRAINTS |o--o| RULES : "translated into"
    CHAT_WINDOWS {
        uuid id PK
        text name
        timestamptz created_at
        timestamptz updated_at
        text model "null is the default"
        text chord_progression "optional"
        json sketch "Score, null before upload"
        int sketch_version
    }
    RUNS {
        uuid id PK
        uuid window_id FK
        timestamptz created_at
        varchar status
        text text
        varchar model
        int llm_calls
        float duration_s
        timestamptz decided_at
        json request "Score, region, text"
        json rules "confirmed then"
        json attempts
        json result
    }
    RULES {
        uuid id PK
        uuid window_id FK
        varchar type
        varchar status
        varchar source
        json value "one Rule"
    }
    CONSTRAINTS {
        uuid id PK
        uuid window_id FK
        uuid rule_id FK "null is guidance only"
        text text "the producer's words"
    }
    REFERENCE_FILES {
        uuid id PK
        uuid window_id FK
        text file_name
        json score
    }
```

- **Why JSON columns.** A run is always written and read whole, and its format is already checked by the models. Columns are kept for what the history list shows and sorts by: time, status, text, model, calls and duration. An index on `created_at` serves that list.
- **JSON and not JSONB.** A track name or an LLM answer may hold a NUL character, which JSONB refuses.
- **Changes to the tables** are Alembic migrations, in the code. The server runs them when it starts, or as soon as it can reach the database.
- **Objects that map to tables:** `Run` to `RUNS`, `Rule` to `RULES`. Score, Patch, Attempt and the results are stored only inside JSON columns.

*Table 7 — Main transactions. Each one is a single database transaction*

| Transaction | What it changes | State |
| --- | --- | --- |
| Start a run | Inserts a `RUNS` row, status *running*. Happens **before** the first LLM call, so nothing is paid for that cannot be recorded | Built |
| Finish a run | Updates the row: status, attempts, result, duration | Built |
| Decide | Sets *accepted* or *rejected*, only if the status is *ready*. A second decision changes nothing and returns an error | Built |
| Delete a run | Deletes the row with its sketch | Built |
| Accept in a window | Decide, and in the same transaction sets `CHAT_WINDOWS.sketch` to the result and adds 1 to `sketch_version` | Planned (M5) |
| Upload a new version | Replaces `sketch`, adds 1 to `sketch_version`, and sets a *ready* run to *rejected* (P4) | Planned (M5) |
| Confirm a rule | Updates the status, and the value if the producer edited it | Planned (M5) |
| Delete a window | Deletes the window. Foreign keys delete its runs, rules, constraints and files (`ON DELETE CASCADE`) | Planned (M5) |

---

## Chapter 4 — Behavioral Analysis

### 4.1 Sequence diagrams

*Figure 7 — Upload a sketch (Built; the start of UC1 and UC3)*

```mermaid
sequenceDiagram
    actor P as Producer
    participant C as Client
    participant A as api.sketches
    participant M as midi_import
    P->>C: Choose a .mid file
    C->>A: POST /sketches
    A->>A: Check the access key and the size (2 MB)
    A->>M: read_sketch(data)
    alt The file can be used
        M-->>A: Score, number of notes that had no end
        A-->>C: 200 Score, and a notice if notes were closed
        C->>A: POST /keys (Score)
        A-->>C: Likely key, only shown
        C-->>P: Grid of tracks and bars
    else Not MIDI, or the time signature changes
        M-->>A: MidiImportError
        A-->>C: 422 with the reason
        C-->>P: The reason
    end
```

*Figure 8 — Ask for an edit, with repairs (Built; UC1 and UC3)*

```mermaid
sequenceDiagram
    actor P as Producer
    participant C as Client
    participant R as runs
    participant D as RunStore
    participant E as edit
    participant L as LLMGateway
    participant V as verifier
    P->>C: Region, request
    C->>R: POST /edits
    R->>R: check_region
    R->>D: start: running
    R->>E: request_edit
    loop At most 4 patches, 8 failed calls
        E->>L: complete(messages)
        alt The call returned an error
            L-->>E: LLMError
            E->>E: Wait, try again
        else An answer
            L-->>E: Text
            E->>E: parse_patch
            E->>V: check_protected_bars
            V-->>E: Pass, or violations
            E->>E: Other checks
            opt Fail
                E->>E: Add the reason
            end
        end
    end
    E-->>R: EditResult
    R->>D: finish
    R-->>C: Result and run id
    C-->>P: The change, or why not
```

The request holds the Score, the region, the text and the model. `check_region` refuses more than 16 bars × 4 tracks. `parse_patch` accepts only the strict format and gives new notes our own ids. The *other checks* are: the patch changes something, the change can be heard, and the music is the same after export and import. Each reason that goes back to the LLM is exact, for example the bar and the note that were touched.

With rules (UC2 and UC4, planned for M3) only one step changes: after C1, the verifier also runs the check of each confirmed rule. The violations of all checks go back to the LLM together.

*Figure 9 — Decide and export (Built; the end of UC1 to UC4)*

```mermaid
sequenceDiagram
    actor P as Producer
    participant C as Client
    participant A as api
    participant D as RunStore
    participant X as midi_export
    P->>C: Play before and after
    alt Accept
        P->>C: Accept edit
        C->>C: The new Score replaces the old one
        C->>A: POST /runs/{id}/decision (accepted)
    else Reject
        P->>C: Reject edit
        C->>A: POST /runs/{id}/decision (rejected)
    end
    A->>D: decide(id, decision), only if ready
    P->>C: Export .mid
    C->>A: POST /exports (Score)
    A->>X: export_midi(score)
    X-->>A: Bytes of a standard MIDI file
    A-->>C: The file
    C-->>P: Download, to open in the DAW
```

*Figure 10 — Cancel a running request (Built; FR27)*

```mermaid
sequenceDiagram
    actor P as Producer
    participant C as Client
    participant A as api.edits
    participant E as edit.request_edit
    participant D as RunStore
    P->>C: Cancel request
    C->>A: Close the connection
    C-->>P: Cancelled, the sketch is unchanged
    A->>A: Checks the connection every second
    A->>E: cancelled = true
    Note over E: A call already running at the provider<br/>cannot be stopped. Its answer is not used
    E-->>A: Abstained, no further call
    A->>D: finish(cancelled)
```

*Figure 11 — Set up rules (Planned: suggestions in M3, words in M4; UC5)*

```mermaid
sequenceDiagram
    actor P as Producer
    participant C as Client
    participant A as api.rules
    participant S as rules.suggest_rules
    participant T as rules.translate_constraint
    participant L as LLMGateway
    C->>A: Ask for suggestions (sketch)
    A->>S: suggest_rules(score), no LLM
    S-->>C: Key, one range per track, grid: all "suggested"
    P->>C: "Keep the bass below C3"
    C->>A: Constraint in words
    A->>T: translate_constraint(text, score)
    T->>L: complete(messages, Rule schema)
    L-->>T: Text
    T->>T: Is it a well-formed rule of a type we check?
    alt Yes
        T-->>C: Rule, "suggested", shown in plain words
    else No
        T-->>C: Guidance only, marked "not verified" (FR16)
    end
    P->>C: Confirm, edit or reject each rule
    Note over C,A: Only confirmed rules are checked from now on
```

*Figure 12 — Work in chat windows (Planned, M5; UC6)*

```mermaid
sequenceDiagram
    actor P as Producer
    participant C as Client
    participant A as api.windows
    participant D as WindowStore
    P->>C: Open a new window, upload a sketch
    C->>A: POST /windows, PUT /windows/{id}/sketch
    A->>D: Save the window and its Score
    P->>C: Ask for an edit in this window
    C->>A: POST /windows/{id}/edits (region, text)
    A->>D: Is another run of this window running?
    alt Yes
        A-->>C: 409, wait or cancel
    else No
        A->>A: The flow of Figure 8, with the saved sketch and rules
    end
    P->>C: Accept
    C->>A: POST /runs/{id}/decision
    A->>D: One transaction: run accepted, sketch replaced
    P->>C: Delete the window, confirm
    C->>A: DELETE /windows/{id}
    A->>D: Delete the window and everything in it
```

While the producer works in another window, the client keeps the first request open. Its result waits in the run record as *ready* (UC6, flow 5.a).

### 4.2 Events

*Table 8 — Events and how the system reacts*

| Event | Reaction | State |
| --- | --- | --- |
| The server starts | Checks the settings, loads the LLM library in the background, updates the tables. If the database is down it starts anyway, and refuses edits until the database answers | Built |
| A request without the right access key | 401. Nothing is read or called. If the server has no key set, it refuses everything (503) | Built |
| The LLM returns an error | Waits 3 s, then longer, up to 15 s, and tries again. Abstains after 8 errors | Built |
| The LLM is silent or slow | One call ends after 5 minutes in total, and the request abstains | Built |
| The provider refuses (wrong key, no credit, unknown model) | Abstains at once with the reason, because trying again does not help | Built |
| A patch fails a check | The exact reason goes back to the LLM. Abstains after the third repair | Built |
| The client closes the connection | No further LLM call. The run is *cancelled* | Built |
| The database fails before the run starts | 503, before any LLM call | Built |
| The database fails after the LLM answered | The producer still gets the edit, without a run id. The error is logged | Built |
| The server stops during a run | The run stays *running*. On the next start it becomes *failed* (P9) | Planned (M5) |
| A new sketch is uploaded into a window | The sketch is replaced; rules, files, model and history stay; a waiting edit is rejected (P4) | Planned (M5) |

### 4.3 States

*Figure 13 — States of a run (Built)*

```mermaid
stateDiagram-v2
    [*] --> running : request recorded
    running --> ready : a patch passed every check
    running --> blocked : our code refused every patch
    running --> failed : the LLM gave no answer
    running --> cancelled : the producer cancelled
    ready --> accepted : accept
    ready --> rejected : reject
    accepted --> [*]
    rejected --> [*]
    blocked --> [*]
    failed --> [*]
    cancelled --> [*]
```

Only *accepted* changes the sketch. The client has matching states: no sketch, idle, asking, result shown, and error. While it is asking, a second request cannot be sent.

*Figure 14 — States of a rule (Planned, M3)*

```mermaid
stateDiagram-v2
    [*] --> suggested : from the sketch, or from words
    suggested --> confirmed : confirm, or edit the value
    suggested --> rejected : reject
    confirmed --> rejected : switch off
    rejected --> confirmed : switch on again
```

A confirmed rule is checked from the next request on. Notes already in the sketch are not checked again (note on FR20 in the ARD).

---

## Chapter 5 — Object-Oriented Analysis

### 5.1 Class diagrams

**Values and functions.** A Score never changes. Applying a patch returns a *new* Score. So the producer can compare before and after, rejecting needs no undo, and a check cannot damage what it checks. For this reason the checks, the patching and the MIDI code are pure functions, shown below as `«module»`. We use classes with behaviour where something must be held: a connection, a key, or a choice of provider.

*Figure 15 — Server: an edit and the LLM (Built; planned parts are marked)*

```mermaid
classDiagram
    direction TB
    class runs {
        <<module>>
        recorded_edit(request, gateway, model, store, cancelled) RecordedResult
        replay(run) EditResult
    }
    class edit {
        <<module>>
        check_region(score, region)
        request_edit(request, gateway, cancelled, on_attempt) EditResult
        build_messages(request) Messages
        parse_patch(text, score) Patch
        is_heard(score, patch) bool
    }
    class LLMGateway {
        <<interface>>
        complete(messages, json_schema, timeout_s) LLMReply
    }
    class LiteLLMGateway {
        model: str
        timeout_s: float
        reasoning_effort: str
        complete(...) LLMReply
    }
    class MockLLMGateway {
        replies: list of MockReply
        calls: list of MockCall
        from_dir(folder) MockLLMGateway
        complete(...) LLMReply
    }
    class DeadlineTransport {
        limit_s: float
        handle_request(request) Response
    }
    class LLMError
    class LLMTimeoutError
    class LLMRefusedError
    class TemplateComposer {
        <<planned M4>>
        compose(request, rules) Patch
    }
    runs --> edit
    edit --> LLMGateway
    edit ..> LLMError : handles
    LLMGateway <|.. LiteLLMGateway
    LLMGateway <|.. MockLLMGateway
    LiteLLMGateway --> DeadlineTransport
    LLMError <|-- LLMTimeoutError
    LLMError <|-- LLMRefusedError
    edit ..> TemplateComposer : after an abstain
```

*Figure 16 — Server: checks and rules (C1 and keys are built; the rest is planned)*

```mermaid
classDiagram
    direction TB
    class c1 {
        <<module>>
        check_protected_bars(score, patch, region) C1Result
    }
    class RuleCheck {
        <<interface, planned M3>>
        rule_type: str
        check(score, patch, rule) CheckResult
    }
    class KeyCheck {
        <<planned M3>>
    }
    class RangeCheck {
        <<planned M3>>
    }
    class GridCheck {
        <<planned M3>>
    }
    class rules {
        <<module, planned M3 and M4>>
        suggest_rules(score) Rules
        translate_constraint(text, score, gateway) Rule
    }
    class keys {
        <<module>>
        estimate_key(score) KeyEstimate
    }
    c1 ..> RuleCheck : then, if C1 passed
    RuleCheck <|.. KeyCheck
    RuleCheck <|.. RangeCheck
    RuleCheck <|.. GridCheck
    rules --> keys
```

*Figure 17 — Server: music and storage (WindowStore is planned)*

```mermaid
classDiagram
    direction TB
    class patching {
        <<module>>
        apply_patch(score, patch) Score
    }
    class midi {
        <<modules midi_import, midi_export>>
        read_sketch(data) ImportedSketch
        export_midi(score) bytes
        same_music(first, second) bool
    }
    class RunStore {
        prepare()
        start(request, model) run_id
        finish(run_id, status, attempts, result, duration_s)
        decide(run_id, decision) bool
        list(limit) RunSummaries
        get(run_id) Run
        delete(run_id) bool
    }
    class WindowStore {
        <<planned M5>>
        create, get, list, delete
        replace_sketch(window_id, score)
        accept(run_id)
    }
    patching ..> midi : result is exported and read again
    WindowStore --> RunStore
```

*Figure 18 — Client (Built)*

```mermaid
classDiagram
    direction LR
    class App {
        score, page, notice
    }
    class UploadPage
    class GridPage {
        region, status, changed
        handleRequest()
        handleCancel()
        decide()
    }
    class TrackBarGrid
    class RequestForm
    class EditOutcome
    class ExportButton
    class ApiClient {
        <<interface>>
        uploadSketch(file)
        requestEdit(score, request, signal)
        recordDecision(runId, decision)
        exportMidi(score)
        listModels()
        estimateKey(score)
    }
    class usePlayback {
        <<hook>>
        play(), pause(), resume(), stop()
        getPosition()
    }
    class Player {
        <<interface>>
    }
    App *-- UploadPage
    App *-- GridPage
    GridPage *-- TrackBarGrid
    GridPage *-- RequestForm
    GridPage *-- EditOutcome
    GridPage *-- ExportButton
    UploadPage --> ApiClient
    GridPage --> ApiClient
    GridPage --> usePlayback
    usePlayback --> Player
```

#### Design patterns

*Table 9 — Patterns and where they are used*

| Pattern | Where | What it gives |
| --- | --- | --- |
| Strategy | `LLMGateway` with a real and a mock version. Planned: `RuleCheck`, one per rule type | The edit flow does not know which LLM answers. Tests need no network |
| Adapter | `LiteLLMGateway` turns the library's answers and errors into ours | One place to change when a provider or the library changes |
| Factory | `get_llm_gateway(settings, model)` | The choice of provider is made once |
| Repository | `RunStore`. Planned: `WindowStore` | SQL is in one file. The rest works with `Run` objects |
| Decorator | `DeadlineTransport` wraps the HTTP transport | A limit on the total time, which the library does not offer |
| Dependency injection | FastAPI `Depends`, and `ApiClient` as a property of `App` | Tests replace the settings, the LLM, the database or the server |
| Value object | `Score`, `Patch`, `MusicalTime` and the other models | No hidden changes |

### 5.2 Class description

For each main class or module: its duty, its conditions, and what an implementer must know.

**`Score`** (Built). The sketch in memory.

- *Invariants:* note ids are unique; every note is on an existing track and ends within the sketch; no two events share a place in a source track; `bar_count` matches the meter and the length.

```text
context Score
inv: notes->isUnique(id) and tracks->isUnique(id)
inv: notes->forAll(n | tracks->exists(t | t.id = n.track_id))
inv: notes->forAll(n | n.start <= n.end and n.end <= duration)
```

**`midi_import.read_sketch(data)`** (Built). Bytes of a file to a Score.

- *Before:* any bytes; nothing is assumed.
- *After:* a valid Score, with the events that are not notes kept as they are. Otherwise `MidiImportError`, with a reason for the producer.
- *Hint:* a note with no end is closed at the next note of the same pitch, or at the end of the track, and is counted.

**`midi_export.export_midi(score)`** (Built). A Score to a file.

- *After:* importing the result gives the same music, which `same_music` checks.
- *Hint:* the resolution is chosen so that every fraction in the Score is a whole number of ticks.

**`verifier.c1.check_protected_bars(score, patch, region)`** (Built). The promise of the product.

- *Before:* none. A wrong region is reported as a violation.
- *After:* the verdict is *pass* only when there are no violations. Every violation is listed, in the order of the patch. Nothing is changed.

```text
context c1::check_protected_bars(score, patch, region): C1Result
post: result.verdict = 'pass' implies
      (patch.removed->union(patch.changed.note_id))
        ->forAll(id | inside(score.note(id), region))
  and (patch.added->union(patch.changed))->forAll(n | inside(n, region))
  and sameRegion(patch.region, region)
```

Here `inside` means: on a track of the region, and both starting and ending within its bars. A note that crosses the edge is protected.

**`patching.apply_patch(score, patch)`** (Built). Makes the new Score.

- *Before:* C1 passed. This function does not check it again.
- *After:* notes the patch does not name are the same, with the same ids. Raises `ValueError` if the result is not a valid Score.

**`edit.request_edit(request, gateway, …)`** (Built). One request, from prompt to result.

- *Before:* the region is on the sketch and within 16 bars × 4 tracks; otherwise `RegionError`, before any LLM call.
- *After:* a *verified* result with a patch that passed every check, or an *abstained* one with a reason. Never an exception because of the LLM.
- *Invariant of the loop:* at most 4 patches and 8 failed calls. Once `cancelled()` is true, no call is made.
- *Hint:* the call blocks, so it runs in a worker thread. The ids of new notes are ours, never the LLM's.

**`LLMGateway.complete(messages, …)`** (Built). One call to one model.

- *After:* the raw text, with tokens, cost and time; or `LLMTimeoutError`, `LLMRefusedError` or `LLMError`.
- *Invariant:* an API key never appears in an error, a log or a run (NFR12).

**`RunStore`** (Built). Runs in PostgreSQL.

- *Invariants:* a run leaves *running* once; only a *ready* run can be decided.
- *After `start`:* the row is saved, or `RunStoreError` is raised and the request stops before any cost.
- *Hint:* migrations run once, under a lock, because several requests may arrive together.

```text
context RunStore::decide(id, decision): Boolean
post: result = (run(id).status@pre = 'ready')
post: result implies run(id).status = decision
post: not result implies run(id).status = run(id).status@pre
```

**`runs.replay(run)`** (Built). Runs the stored LLM answers through the same code.

- *After:* the same verdicts and the same sketch as the first time. No LLM and no network.

**`RuleCheck`** (Planned, M3). One class for each rule type, in a list by type.

- *Before:* the rule is confirmed, and C1 passed.
- *After:* as in C1: a verdict, and every exact violation with its note, track and bar.
- *Hints:* only notes the patch adds or changes are checked. **Key:** the pitch modulo 12 is in the set; drum tracks are skipped. **Range:** lowest ≤ pitch ≤ highest, on the rule's track; a range on a drum track is refused. **Grid:** the distance from the start to the nearest grid line is at most 1/8 of the step, calculated with fractions.

**`rules.suggest_rules(score)`** (Planned, M3). Rules from the sketch, with no LLM.

- *After:* every rule is *suggested*. One key when the tracks agree, otherwise the 3 closest; the range of each track that has notes and is not drums; the largest grid step that every note fits, or none.
- *Hint:* the key comes from `estimate_key`, which is built. When tracks count as agreeing is set in M3, with labelled test sketches (R4).

**`rules.translate_constraint(text, score, gateway)`** (Planned, M4). Words to a rule.

- *After:* a well-formed rule, *suggested*; or nothing, and the text is sent as guidance only (FR16). It is never confirmed by the system itself.

**`TemplateComposer.compose(request, rules)`** (Planned, M4). A simple part without the LLM: bass on the roots, arpeggios, drum patterns.

- *After:* a Patch that goes through the same checks as a patch from the LLM.

**`WindowStore`** (Planned, M5). Chat windows in PostgreSQL.

- *Invariants:* at most one *running* run for each window; `sketch_version` only grows.
- *Hint:* `accept` compares the version the run started from with the current one, and refuses if they differ.

### 5.3 Packages

*Figure 19 — Packages (new ones are planned)*

```mermaid
flowchart TB
    subgraph client["src/client/src"]
        pages --> grid
        pages --> audio
        pages --> capi["api"]
    end
    contracts["src/contracts<br/>JSON Schema, TypeScript types"]
    subgraph server["src/server/cohendrix"]
        api --> core["runs, edit"]
        core --> llm
        core --> verifier
        core --> music["patching, midi_import,<br/>midi_export, keys"]
        core --> store["run_store, migrations<br/>window_store: planned"]
        api --> rulesp["rules: planned"]
        rulesp --> llm
        rulesp --> music
        verifier --> schemas
        music --> schemas
        store --> schemas
    end
    capi --> contracts
    schemas -. "generates" .-> contracts
```

Two rules keep the packages apart. `verifier` may import only `schemas`, so no check can call an LLM or the database. Only `llm` may import the LiteLLM library. One thing still goes the wrong way: `schemas.edit` and `schemas.run` import the type `C1Result` from `verifier`. It moves to `schemas` in M3, when every check gets one result type (P6).

*Table 10 — HTTP interface. All routes except `/health` need the access key*

| Route | Does | State |
| --- | --- | --- |
| `GET /health` | Says that the server is up | Built |
| `POST /sketches` | A `.mid` file in, a Score out | Built |
| `POST /keys` | The likely key of a Score | Built |
| `GET /models` | The models that can be used now | Built |
| `POST /edits` | One request in, a verified patch or an abstain out | Built |
| `POST /exports` | A Score in, a `.mid` file out | Built |
| `GET /runs`, `GET`, `DELETE /runs/{id}`, `POST /runs/{id}/decision` | History, one run, delete, accept or reject | Built |
| `POST /rules/suggestions`, `POST /rules/translations` | Suggest rules from a sketch; translate words | Planned (M3, M4) |
| `GET`, `POST /windows`, `GET`, `PATCH`, `DELETE /windows/{id}` | List, open, read, rename or change the model, delete | Planned (M5) |
| `PUT /windows/{id}/sketch`, `/references`, `/rules`, `/edits`, `/runs` | The same work as above, inside one window | Planned (M5) |

### 5.4 Unit testing

Tests are written for the conditions in 5.2, not for single values.

*Table 11 — Unit tests by class*

| Class or module | Properties tested | State |
| --- | --- | --- |
| `Score`, `Patch`, `Rule` | Every invariant refuses a bad object; the committed JSON Schema and examples match the models | Built |
| `midi_import` | Types 0 and 1, overlapping notes, notes with no end, a change of meter, broken files; each refusal has a reason | Built |
| `midi_export` | Import after export gives the same music, also with triplets and after an edit | Built |
| `c1` | Notes that end on the edge, start on the edge, or cross it; velocity; an empty region; drums; a note moved into a protected bar; an unknown id; a wrong region; the order of violations | Built |
| `edit` | A refused patch is repaired with its reason; abstains after 3 repairs; a failed call does not use a repair; a cancelled request makes no further call; ids are ours | Built |
| `llm` | Timeouts, refusals and errors are told apart; the key is removed from errors; the limit holds even when data keeps arriving | Built |
| `RunStore`, `runs` | Every end state; a decision only once; replay gives the same result; no LLM call when the database is down | Built |
| `keys` | Clear and unclear keys, too few notes, drums left out | Built |
| Client | Marking a region, the change list, playback times, cancel, accept and reject, error messages | Built |
| `RuleCheck` | On the exact limit, one step past it, drum tracks; one broken patch (mutant) for each way to break the rule | Planned (M3) |
| `suggest_rules`, `translate_constraint` | Labelled sketches; phrases with a known rule; anything malformed is not a rule | Planned (M3, M4) |
| `WindowStore` | Windows do not affect each other; delete leaves nothing; an old version is refused | Planned (M5) |

---

## Chapter 6 — User Interface Draft

The client is one page in the browser. The screenshots show the Alpha with a mock LLM and our demo sketch.

**Upload (Built).** *In:* a `.mid` file. *Out:* the grid, or the reason the file was refused. It has one file field and one button, so it is not shown here.

**Grid (Built).** *In:* a region, by dragging over bars or with the fields; the request in words; the model. *Out:* the sketch as tracks × bars with its notes, the likely key, playback with a moving line, and the time while waiting, with a cancel button.

*Figure 20 — The grid while a request is running*

![The grid with bass bars 5 to 8 marked, the request, and the cancel button](images/add-grid.png)

**Result (Built).** *In:* accept or reject, as a whole. *Out:* how many notes were added, removed and changed; the bars before and after, each with its own play button; a list of the changed notes.

*Figure 21 — A checked edit, before the decision*

![Before and after of the edited bass bars, with the accept and reject buttons](images/add-result.png)

**Blocked (Built).** *Out:* that nothing was changed, and which bar and note were the problem.

*Figure 22 — An edit that was blocked*

![The message that nothing was changed, with the protected note that the patch touched](images/add-blocked.png)

**Chat windows and rules (Planned, M3–M5).** *In:* open, switch, rename or delete a window; confirm, edit or reject a rule; a constraint in words; reference files; chords. *Out:* the window as it was left, the state of each rule, and the history with the outcome of each request. The grid and the result stay as they are, inside the window.

*Figure 23 — Drawing of a chat window*

![A list of windows on the left, the grid and request in the middle, rules and history on the right](images/add-chat-window.svg)

---

## Chapter 7 — Testing

### 7.1 Kinds of tests

*Table 12 — Test levels*

| Level | What it runs | When | State |
| --- | --- | --- | --- |
| Unit | One module or component (5.4) | Every pull request | Built |
| Contract | Models, JSON Schemas, TypeScript types and examples agree | Every pull request | Built |
| Full flow | The real server and a real PostgreSQL, with a mock LLM: upload, edit, repair, decide, export, import again, compare | Every pull request | Built |
| Live LLM | The same requests on real models. We record time, cost and success | By hand, before a change of model or prompt | Built |
| Browser | A whole edit in Chrome, Firefox and Edge | Before version 1.0 | Planned (M5) |
| DAW | An exported file opened by a person | Now (#61), and before version 1.0 | Open |
| Producers | The [user survey](../planning/user-survey-plan.md) in two rounds, and a blind comparison with the customer | March and May 2027 | Planned |

We merge a pull request only after the lint, format, type and test jobs pass and both Docker images build. CI holds no LLM key, so it cannot spend money. On 1 January 2027, 199 server tests and 115 client tests pass.

### 7.2 Tests by subsystem

*Table 13 — Main tests, steps and results*

| Subsystem | Steps | Expected | Result |
| --- | --- | --- | --- |
| Import and export | Import each test file, export it, import again | The same music. Files we do not support are refused with a reason | Pass |
| Verifier | 150 random patches through the whole server, on 6 combinations of file and region. A separate comparison, which does not use our check, looks at the protected notes | Every protected note and every other event is identical | Pass |
| Verifier, reversed | Switch the C1 check off and run the same tests | The tests fail | 13 tests failed, as they should |
| Repair loop | The mock first returns a patch that touches a protected bar, then a good one | One repair, then a verified edit | Pass |
| Abstain | The mock returns a bad patch every time | Blocked after 4 patches. The sketch is unchanged | Pass |
| LLM faults | The mock returns errors, or never answers | Another try, then abstain. No crash | Pass |
| Runs | Record, decide, decide again, delete, and replay from the database | One decision; the same result on replay | Pass |
| Live edits | Three requests, twice each, on an 8-bar sketch, 29 December 2026 | A verified edit | Default model: 5 of 6. Five larger models: 29 of 29 counted runs; runs broken by our own network or account limits were repeated. Times are under NFR2 |

### 7.3 Tests of the non-functional requirements

*Table 14 — One test for each requirement in ARD, Chapter 4*

| ID | Target in short | How we test it | Result on 1 January 2027 |
| --- | --- | --- | --- |
| NFR1 | Our code: p95 < 2 s | A script that changes every note of the largest region; later, the time stored in each run | **Met.** p95 0.62 s in 100 runs, 16 bars × 4 tracks, 1,024 notes, on one of our computers |
| NFR2 | A call ≤ 5 min; median request ≤ 60 s with the default model | A slow mock; times in the runs | Limit **met** in tests. Median 33 s, longest 69 s, in 5 edits. To be measured again in M3 |
| NFR3 | 10 reference files and rules in ≤ 5 min | Import a sketch with 10 files | Planned (M3, M4) |
| NFR4 | 16 bars × 4 tracks | Requests at the limit and one bar past it | **Met** with the mock. Live edits so far: 8 bars |
| NFR5 | ≤ 4 patches, ≤ 8 failed calls | Count the calls of the mock | **Met** |
| NFR6 | Protected notes never change | 10,000 random patches, and full-flow runs | 150 of 150 identical. 10,000 is planned (M3) |
| NFR7 | Every check is always right | Hand-written cases, and mutants for each check | C1: **met** on hand-written cases, with one mutant. Generated mutants come with C2–C4 (M3) |
| NFR8 | Faults end in abstain | Mock with errors, timeouts and bad patches | **Met** |
| NFR9 | Replay gives the same result | Run stored answers again and compare | **Met** |
| NFR10 | Every export is a valid file | Import every export in CI; open one in a DAW | CI **met**. DAW still open (#61) |
| NFR11 | Data goes only to the chosen LLM, and is deleted with its window | Inspect outgoing requests; search the tables after a delete | A run is deleted with its sketch. The rest comes with windows (M5) |
| NFR12 | No API key in the browser or in a run | Search runs, errors and responses for the key | **Met** for runs, errors, logs and the answer to an edit |
| NFR13 | Chrome, Firefox and Edge | A whole edit in each browser | Used in Chrome. A test in all three is planned (M5) |
| NFR14 | A new model is one line in a list | The same suite with another model or the mock | **Met.** The same edits ran on several models with no change in the code of the checks |
| NFR15 | Opens in Ableton Live, FL Studio and Logic Pro | Open an export by hand in each | Open (#61) |
| NFR16 | English | Review of every screen | **Met** in the Alpha |
| NFR17 | No access without the key | Each route without a key, and with a wrong one | **Met** |

Usability and cost have no target yet. Both are set after the M3 baseline (ARD 4.1.5 and 4.1.7). The plan for the user survey is a [separate document](../planning/user-survey-plan.md).
