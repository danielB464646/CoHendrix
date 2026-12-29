# Original four-instrument MIDI sample pack

These are original, deterministic demo compositions created for CoHendrix.
They are not downloaded commercial songs, transcriptions, real artist
performances, or Gemini output. No third-party recordings or source MIDI were
used to create these patterns. They are intended as editable demonstration
material for this project, not realistic acoustic performances.

| Folder | BPM | Tonal context | Feel |
| --- | --- | --- | --- |
| `velvet-circuit` | 104 | E minor | 32-bar neo-soul: extended voicings, syncopated bass, guitar answers |
| `horizon-drive` | 128 | D minor | 32-bar progressive house: arps, breakdown/build, drop |
| `after-the-storm` | 96 | D minor | 32-bar cinematic rock: quiet opening, riffs, half-time bridge |
| `blue-hour` | 116 | C major / jazz | 32-bar lounge: walking bass, swung comping, melodic guitar |
| `indie-pulse` | 110 | A minor: Am - F - C - G | Straight rock; picked guitar |
| `house-lift` | 124 | B minor: Bm - Em - A - D | Four-on-the-floor; offbeat chords/bass |
| `late-night` | 86 | D minor: Dm7 - Bbmaj7 - Fmaj7 - C7 | Sparse hip-hop; extended voicings |
| `shuffle-room` | 100 | A blues: A7 - D7 - A7 - E7 | Swing; walking bass |

Every folder contains five files:

- **project.mid**: all four instruments in one file.
- **bass.mid**, **piano.mid**, **guitar.mid**, **drums.mid**: one musical
  instrument per file, with matching tempo and the same arrangement length.

**Eight arrangements x five files = 40 MIDI files total**, not 40 different
songs. The four showcase arrangements are 32 bars each; the four starter sets
are eight bars each. Showcase sections are opening (1-8), main (9-16),
breakdown/bridge (17-24), and finale (25-32), with changed orchestration,
velocity dynamics, fills and a final cadence.

Files use Standard MIDI format 1 at 480 PPQ.
The per-instrument files include a tempo/meta track as well as their note
track; "one instrument" is not necessarily "one physical MIDI track."
Instrument channels/programs are the editor's fixed General MIDI assignments.
These files are also usable by other MIDI-capable software.

## In the editor

Use the **Showcases & starter sets** panel:

- **Load full arrangement** -> review all four mappings -> Import mapped parts.
- Select an instrument lane, then **Load sample into selected track** to
  replace only that lane. This uses the current session tempo, which may differ
  from the sample's native tempo. For native playback, load the full arrangement.
- **Download set's multitrack MIDI** downloads the complete file.

Or use the normal local-file import controls on these files. All notes remain
editable, and the original files are not changed by editing.

## Reproduce the pack

From `src/midi_editor`:

```powershell
node scripts\create-samples.ts
```

The generator is [`../../scripts/create-samples.ts`](../../scripts/create-samples.ts);
composition definitions are [`../../src/samples.ts`](../../src/samples.ts).
Regeneration overwrites only the known generated sample MIDI paths in these
eight folders. Do not edit the bundled binaries as your working project;
save your edited sessions separately.
