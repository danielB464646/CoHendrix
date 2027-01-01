# Co-Hendrix — User Survey Plan

**Team:** Oren Kashani · Stav Ronen · Daniel Blanga · Eden Sabika

**Academic advisor:** Dr. Avi Segal · **Customer:** DJ LIRANO (Liron Goldvaser), producer and DJ

**Course:** SE Senior Project, Ben-Gurion University · Iteration 1, January 2027

---

## 1. Purpose

Producers will use Co-Hendrix on their own music, without training. This plan says how we find out whether they can. It is a plan only. No session has taken place yet.

The course asks for three things, and each has a chapter:

| The course asks for | Where |
| --- | --- |
| Running the main processes, to confirm the menu flow | Chapter 5 |
| A walk through every screen | Chapter 6 |
| A usability questionnaire | Chapter 7, and the forms in Appendices A and B |

We want to answer five questions:

1. Can a producer get from a `.mid` file to an accepted edit without help?
2. Is the order of the steps (upload, mark, ask, decide, export) the order they expect?
3. Do they understand what may change and what is protected, and do they believe it?
4. When an edit is blocked or takes long, do they know what happened and what to do?
5. How much do they still fix by hand in their DAW afterwards?

The survey is not about whether the music is good. That is the blind comparison with the customer, a separate study in May ([ARD 4.1.5](../requirements/ard.md#415-usability)).

## 2. Participants

Five producers: DJ LIRANO and four others. Each of them:

- makes music in a DAW and has worked with MIDI in the last year;
- is not on the team, and has not seen Co-Hendrix before (except DJ LIRANO);
- can read simple English, because the screens are in English (NFR16).

We look for a mix: at least two different DAWs, and at least one person who has never used an AI music tool.

Five people usually show the most serious problems. They are too few for statistics, so we report each answer and never claim a percentage of all producers.

## 3. Two rounds

*Table 1 — Rounds*

| | Round 1 | Round 2 |
| --- | --- | --- |
| Version | The Alpha, with the fixes made until then | Version 1.0 |
| Goal | Find problems while they can still be fixed | Check that the fixes helped, and test the new screens |
| Participants | 3: DJ LIRANO and two producers | 5: the same three, and two who are new |
| Tasks | T1 to T7 | T1 to T10 |
| Length | 60 minutes | 90 minutes |

The two new people in round 2 matter: the other three already know the system. We show the results of the two groups separately.

*Table 2 — Calendar*

| When | What |
| --- | --- |
| By 15 February 2027 | Ask the participants, and agree on dates |
| 1–5 March | Prepare (Chapter 10), and one pilot session with somebody outside the team. Its results are not counted |
| 8–16 March | Round 1 |
| By 22 March | Summary of round 1, and an issue for every problem we decide to fix |
| Until the end of April | Fixes, next to the work on version 1.0 |
| 3–14 May | Round 2, with no sessions on 11–12 May |
| By 21 May | Summary of both rounds, for the final report |

## 4. A session

One participant at a time, in person, or by video call with a shared screen. Two team members are present. The **guide** reads the tasks and asks the questions. The **observer** writes and does not speak. The roles rotate in the team.

*Table 3 — Order of a session*

| Part | Round 1 | Round 2 |
| --- | --- | --- |
| Welcome, consent, and a few questions about their work | 5 min | 5 min |
| Tasks, without any explanation of the screens | 30 min | 50 min |
| Walk through the screens | 10 min | 15 min |
| Questionnaire, filled in alone | 5 min | 5 min |
| Open talk | 10 min | 15 min |

**The tasks come first.** A walk through the screens teaches the participant where everything is. If it came first, the tasks would no longer show whether the flow is clear.

**Rules for the guide**

- Say once at the start: "We are testing the system, not you."
- Ask them to think aloud.
- Give the goal, never the name of a button.
- Help only after 2 minutes with no progress, or when they ask twice. Write down that help was given.
- Do not defend or explain the design until the open talk.

**The sketch.** Everybody works on the same prepared sketch of four tracks, with some empty bars for task T4. A participant may also try a sketch of their own, under the terms of Chapter 9.

**The AI model.** We use the default model. Before each session we make one edit, to check that it answers. If the model is down during a session, we move to a prepared copy of the system with recorded answers, and mark its times as not valid.

## 5. Running the main processes

*Figure 1 — The expected flow. Dashed boxes are planned for version 1.0*

```mermaid
flowchart LR
    W["Chat windows"]:::planned -.-> U["Upload"]
    U --> G["Grid:<br/>look and listen"]
    G -.-> R["Rules:<br/>confirm"]:::planned
    R -.-> M["Mark bars,<br/>write a request"]
    G --> M
    M --> A["Wait"]
    A -- "cancel" --> G
    A --> E["Edit ready:<br/>before and after"]
    A --> N["Nothing<br/>was changed"]
    E -- "accept or reject" --> G
    N --> G
    G --> X["Export"]
    classDef planned stroke-dasharray: 5 5
```

*Table 4 — Tasks. The participant hears only the goal*

| Task | The goal we read | Expected path | Done when | Covers |
| --- | --- | --- | --- | --- |
| **T1** Upload | "This file is a sketch from your DAW. Bring it into the system." | Upload → choose the file → Upload sketch → the grid opens | They see the grid | FR1 |
| **T2** Look and listen | "Tell me what is in the sketch. Then play only the bass in bars 5 to 8." | Grid → mark the bass, bars 5–8 → play | Only those bars play | FR21 |
| **T3** Edit | "The bass in bars 5 to 8 is boring. Get a busier one. Nothing else may change." | Mark → write → Ask for an edit → play before and after → Accept or Reject | They decide, after listening to both | UC1 |
| **T4** Generate | "The lead is empty in bars 3 and 4. Get a melody there." | Clear marking → mark the empty bars → write → ask → decide | They decide | UC3 |
| **T5** Change your mind | "Ask for any other change, with a different AI model. Then stop it before it ends." | Mark → write → AI model → ask → Cancel request | They can say that the sketch did not change | FR24, FR27 |
| **T6** A blocked edit | "Ask for this change." Then: "What happened? What would you do now?" | Read "Nothing was changed" → change the request or try again | They explain it in their own words | FR17 |
| **T7** Export | "Take the result back to your DAW, and make it ready to use." | Export .mid → open it in the DAW | The file is open, and we have counted their fixes | FR20 |
| **T8** Rules *(round 2)* | "Make sure the next edits stay in the key, and that the bass never goes above C3." | Rules → confirm the key → write the limit → confirm → ask for an edit | Both rules are confirmed | UC5, UC2 |
| **T9** Windows *(round 2)* | "Start on a second song while the first edit is running. Then go back to the first." | Ask → New window → upload → return to the first window | They find the waiting edit | UC6 |
| **T10** New version *(round 2)* | "You changed the sketch in your DAW. Continue with the new file, and keep your rules." | New version → choose the file | The new sketch is shown, with the same rules | FR26 |

T6 runs on the prepared copy with recorded answers, because a real model would not fail on request. We tell the participant after the task.

*Table 5 — What the observer writes for each task*

| Measure | How |
| --- | --- |
| Result | Alone / with help / not finished |
| Path | The steps they really took, next to the expected path. Each wrong turn is one line |
| Time | From the end of reading the goal. We separate the time that the AI worked |
| Words | What they call things, and where they hesitate |
| From the first request to an accepted edit | From the run records, where every request and decision is saved |
| Manual fixes in the DAW | The number of notes or settings they change in T7, and why |

**When is the flow confirmed?** For each task, when at least 2 of 3 people in round 1, and 4 of 5 in round 2, finish it alone and with no more than one wrong turn. If not, the step where they left the path becomes an issue. These limits decide what we fix. They are not the usability targets of the ARD, which are set with the customer after the M3 baseline.

## 6. Walk through every screen

After the tasks, we open each screen again. On every screen we ask the same three questions, and then one of its own:

1. What is this screen for?
2. What can you do here? What would you press first?
3. Is something missing, or not needed?

*Table 6 — Screens*

| No. | Screen | What is on it | Its own question | State |
| --- | --- | --- | --- | --- |
| S1 | Upload | File field, Upload sketch | Which files do you think it accepts? | Built |
| S2 | Upload refused, or accepted with a notice | The reason, or the number of notes that were closed | What would you do with this message? | Built |
| S3 | Grid before an upload | "No sketch uploaded yet" | How do you continue from here? | Built |
| S4 | Grid | Tracks × bars with notes, length, likely key, play, marking | What does a dark blue cell mean? And a dimmed one? | Built |
| S5 | Request | Tracks and bars, text, AI model, Ask for an edit | What will the AI be allowed to change now? | Built |
| S6 | Waiting | Time so far, Cancel request | How long would you wait? | Built |
| S7 | Edit ready | Before and after, list of changed notes, Accept edit, Reject edit | How do you know that the rest was not touched? | Built |
| S8 | Nothing was changed | The reason, and the bar and note | Is your sketch still safe? | Built |
| S9 | Export | Export .mid | What will be in the file? | Built |
| S10 | Rules | Suggested and confirmed rules, a rule in your own words | Which of these rules are active now? | Planned, round 2 |
| S11 | Chat windows | List of windows, new, rename, delete | What will be lost if you delete this one? | Planned, round 2 |
| S12 | History | Past requests and how they ended | What can you learn from this list? | Planned, round 2 |

**Places we already suspect.** We look at these closely, and do not warn the participant:

- Marking means two things: what may change, and what is played.
- Upload and Grid look like two pages with equal weight. Uploading a new sketch replaces the current one without asking, together with an edit that waits for a decision.
- "Protected" appears as text and as dimmed cells, with no sign on the track itself.
- After "Nothing was changed" there is no button that says what to do next.

## 7. Questionnaire

Twelve statements, each with an answer from 1 (do not agree at all) to 5 (agree completely), and three open questions. The participant fills it in alone, on paper or in an online form. It is in Hebrew (Appendix B). The English source is in Appendix A.

*Table 7 — What the statements measure*

| Topic | Statements |
| --- | --- |
| Easy to learn and use | 1, 2, 3 |
| Clear flow | 4, 5, 6 |
| Control and trust | 7, 8, 9 |
| Useful in real work | 10, 11, 12 |

Statements 3, 6 and 9 are negative, so a person who marks the same number everywhere is easy to notice. For these three, 1 is the best answer.

We wrote the statements ourselves, because the questions that matter to us (protected bars, blocked edits) are not in general questionnaires. The price is that our results cannot be compared with other products.

## 8. From answers to fixes

After each round the team meets once and goes over the observer's notes.

*Table 8 — How serious a problem is*

| Level | Meaning | What we do |
| --- | --- | --- |
| Blocking | Somebody could not finish a task, or believed that their music was damaged | Fix before the next round |
| Serious | Help was needed, or two people took the same wrong turn | Fix before version 1.0 |
| Small | They hesitated, or said they do not like something | Fix if it is cheap |

Each problem becomes a GitHub issue with the screen, the task and what was seen. The summary of a round is two pages:

- a table of tasks and participants: alone, with help, not finished;
- time to an accepted edit, and manual fixes, for each person;
- all the answers to each statement, and the middle one. No averages, because there are only a few people;
- the problems by level, and what we decided.

In round 2 we put the same table next to the one from round 1.

## 9. Consent and privacy

- Participants sign a short form (Appendix B) before we start. They can stop at any moment, with no reason.
- We record the screen and the voice only if they agree. Without a recording, the observer writes more.
- Names are not written in the notes or the report. People are P1 to P5. DJ LIRANO is named only if they agree, because as the customer they are easy to recognise.
- Recordings stay in a folder that only the team can open, and are deleted by 30 June 2027.
- **A sketch of their own** is sent to the AI provider like any other request. Our Gemini key is on the free tier today, and under [its terms](https://ai.google.dev/gemini-api/terms) Google may use that content to improve its products, and people may read it. So we use a participant's own sketch only with their written consent, and only with a paid key. Nobody has to bring one. After the session we delete its run records.

## 10. What we prepare

- [ ] A sketch with four tracks, and a lead that is empty in bars 3 and 4. Our demo sketch has notes in every bar
- [ ] The second song for T9 and the changed version for T10 *(round 2)*
- [ ] A copy of the system with recorded answers, for T6 and for a day when the model is down
- [ ] A computer with the system and a DAW. Participants may open the export in their own DAW
- [ ] An export that was opened in a DAW by the team (#61), before anybody is asked to do T7
- [ ] A paid key, if somebody brings a sketch of their own (billing is still an open question)
- [ ] The forms, printed or online
- [ ] An answer from Dr. Segal: does the survey need an approval from the university?

## 11. Risks

| Risk | What we do |
| --- | --- |
| We do not find four producers | Ask DJ LIRANO for contacts already in January. If one is missing, run with fewer people and say so. We do not fill the place with somebody who does not work in a DAW |
| The AI answers slowly or not at all | One test edit before each session, and the copy with recorded answers |
| People are polite to us | Two members only, no explaining, and the questionnaire is filled in alone |
| Version 1.0 is late | Round 2 tests what exists, and the missing tasks are listed in the summary |

---

## Appendix A — Forms, English source

### A.1 Before the tasks

1. How long have you been making music in a DAW, and which one?
2. What do you use MIDI for?
3. Have you used AI tools for music? Which, and what for?

### A.2 Questionnaire

1. I knew how to start without an explanation.
2. I would learn to work with this system quickly.
3. I needed help to finish the tasks.
4. At each step I knew what to do next.
5. The order of the steps fits the way I work.
6. I got lost between the screens.
7. It was clear to me which bars may change and which may not.
8. I trust the system not to touch what I did not mark.
9. When no edit was made, I did not understand why.
10. The edits I got were close to what I asked for.
11. Listening to before and after helped me decide.
12. I would use this system on my own music.

Open questions:

- What was the most difficult moment?
- What would you change first?
- What did you like?

### A.3 Consent

I agree to take part in a test of Co-Hendrix, a student project at Ben-Gurion University. I know that the system is tested, not me, and that I can stop at any time. My name will not appear in the report.

- [ ] I agree to a recording of the screen and my voice. It will be deleted by 30 June 2027.
- [ ] I am using a sketch of my own, and I agree that it is sent to an outside AI provider for the edits.

Name, date, signature

---

## Appendix B — Forms, Hebrew version for participants

<div dir="rtl" lang="he">

### ב.1 לפני המשימות

1. כמה זמן אתם יוצרים מוזיקה ב-DAW, ובאיזה?
2. למה אתם משתמשים ב-MIDI?
3. האם השתמשתם בכלי AI למוזיקה? באילו, ולמה?

### ב.2 שאלון

לכל משפט בחרו מספר מ-1 (כלל לא מסכימים) עד 5 (מסכימים מאוד).

1. ידעתי איך להתחיל בלי הסבר.
2. אוכל ללמוד לעבוד עם המערכת הזאת מהר.
3. הייתי צריך או צריכה עזרה כדי לסיים את המשימות.
4. בכל שלב ידעתי מה לעשות עכשיו.
5. סדר השלבים מתאים לדרך שבה אני עובד או עובדת.
6. הלכתי לאיבוד בין המסכים.
7. היה לי ברור אילו תיבות יכולות להשתנות ואילו לא.
8. יש לי אמון שהמערכת לא תיגע במה שלא סימנתי.
9. כשלא בוצעה עריכה, לא הבנתי למה.
10. העריכות שקיבלתי היו קרובות למה שביקשתי.
11. ההאזנה ל"לפני" ול"אחרי" עזרה לי להחליט.
12. הייתי משתמש או משתמשת במערכת הזאת על המוזיקה שלי.

שאלות פתוחות:

- מה היה הרגע הכי קשה?
- מה הייתם משנים קודם?
- מה אהבתם?

### ב.3 הסכמה

אני מסכים או מסכימה להשתתף בבדיקה של Co-Hendrix, פרויקט סטודנטים באוניברסיטת בן-גוריון. ידוע לי שהמערכת היא שנבדקת ולא אני, ושאפשר להפסיק בכל רגע. השם שלי לא יופיע בדוח.

- [ ] אני מסכים או מסכימה להקלטה של המסך ושל הקול שלי. ההקלטה תימחק עד 30 ביוני 2027.
- [ ] אני משתמש או משתמשת בסקיצה שלי, ומסכים או מסכימה שהיא תישלח לספק AI חיצוני לצורך העריכות.

שם, תאריך, חתימה

### ב.4 המשימות

המנחה מקריא או מקריאה רק את המטרה.

1. הקובץ הזה הוא סקיצה מה-DAW שלכם. הכניסו אותו למערכת.
2. ספרו לי מה יש בסקיצה. אחר כך נגנו רק את הבס בתיבות 5 עד 8.
3. הבס בתיבות 5 עד 8 משעמם. השיגו בס עמוס יותר, בלי ששום דבר אחר ישתנה.
4. הליד ריק בתיבות 3 ו-4. השיגו שם מלודיה.
5. בקשו שינוי אחר כלשהו, עם מודל AI אחר. אחר כך עצרו אותו לפני שהוא מסתיים.
6. בקשו את השינוי הזה. מה קרה? מה הייתם עושים עכשיו?
7. קחו את התוצאה בחזרה ל-DAW שלכם, והכינו אותה לשימוש.
8. ודאו שהעריכות הבאות יישארו בסולם, ושהבס אף פעם לא יעלה מעל C3. *(סבב 2)*
9. התחילו לעבוד על שיר שני בזמן שהעריכה הראשונה רצה. אחר כך חזרו לשיר הראשון. *(סבב 2)*
10. שיניתם את הסקיצה ב-DAW. המשיכו עם הקובץ החדש, ושמרו על הכללים שלכם. *(סבב 2)*

</div>
