# Four-track MIDI Workspace

A separate, local demo workspace for **Bass, Piano, Guitar, and Drums**.
It does not replace Drum Lab and does not call Gemini or any external service.
No npm install, Python, DAW, plugin, or SoundFont is needed. The recorded
sound bank is already bundled locally; playback does not download from a CDN.

## Start

Requires Node.js 24.12 or later (verified on Node 26.15.1).

From the repository root in PowerShell:

```powershell
.\src\midi_editor\start.ps1
```

Or, from this directory:

```powershell
node server.ts
```

Open **http://127.0.0.1:5174/** and keep the terminal open. Ctrl+C stops it.
For the CoHendrix demo, export the edited `.mid` from CoHendrix, then choose
**Import multitrack MIDI** here and select the downloaded file. Workspace
does not need CoHendrix configuration or an API key.
From another PowerShell window, run `.\stop.ps1` from this folder. If you
started on a custom port, give `stop.ps1` the same `-Port`.
This is a different server/port from Drum Lab on 5173. If 5174 is already
occupied, use the existing editor or stop its terminal first; the script never
kills an unknown process. `.\start.ps1 -Port 5175` selects another port.
Different ports/hostnames have separate browser backups.

## First use

### Included local MIDI sample library

The **Showcases & starter sets** panel offers eight original arrangements:

| Set | BPM | Key / feel |
| --- | --- | --- |
| SHOWCASE / Velvet Circuit | 104 | E minor / neo-soul |
| SHOWCASE / Horizon Drive | 128 | D minor / progressive house |
| SHOWCASE / After the Storm | 96 | D minor / cinematic rock |
| SHOWCASE / Blue Hour | 116 | C major / jazz lounge |
| Indie Pulse | 110 | A minor / straight rock |
| House Lift | 124 | B minor / four-on-the-floor |
| Late Night | 86 | D minor / sparse hip-hop |
| Shuffle Room | 100 | A blues / swung groove |

The four showcases have **32 bars** with opening, main, breakdown/bridge, and
finale sections. They use extended voicings, distinct bass/guitar phrases,
velocity dynamics, fills and orchestration changes, rather than a repeated
starter loop. The original four starter sets remain eight bars.
Each includes all four instruments and five actual local MIDI files:
`project.mid`, `bass.mid`, `piano.mid`, `guitar.mid`, and `drums.mid`.
That is **8 arrangements x 5 files = 40 MIDI files**, stored in
[`public/samples/`](public/samples/README.md).
These are deterministic original demo compositions, not downloaded songs or
LLM outputs.

Choose a set, then:

- **Load full arrangement** opens the normal mapping dialog with all four parts.
  Confirm to replace the session at the sample's native tempo.
- **Load sample into selected track** opens only the corresponding instrument
  file and replaces only that lane, retaining your current session's tempo.
- **Download set's multitrack MIDI** saves the full MIDI for external use.

For a coherent starting arrangement, load a full set first. Each set's individual
parts are aligned to the same tempo/key/timeline. Mixing melodic parts from
different sets does not automatically transpose or harmonize them.

To reproduce the checked-in sample files without downloads:

```powershell
node scripts\create-samples.ts
```

This overwrites only the known generated MIDI filenames in the eight bundled
sample directories. Save edited work separately.

For a showcase, select **Velvet Circuit**, click **Load full arrangement**,
confirm mappings, keep **Studio samples (local)**, and press Play.
Bars 9-16 demonstrate the main section; 17-24 is the breakdown, and 25-32
the final return. The default initial session is still the small original
eight-bar demo unless your browser restores an existing project.

### Sound bank

**Studio samples (local)** uses 33 bundled recordings (~6.08 MB compressed):
sampled piano, electric bass, acoustic guitar, and an electronic TR-808 drum kit.
The first Play loads/decodes the local files, then reuses them. Velocity controls
level; pitches between recorded notes use nearest-sample transposition.
Piano/guitar have a subtle generated room impulse; the master bus uses a
compressor. There is only one recorded velocity layer, not a concert instrument
library with round robins or detailed articulations.

The drum kit is electronic, not an acoustic rock/jazz kit. Alternate drums map
to available samples, and unknown percussion uses the nearest sampled voice.
Samples are not embedded into exported MIDI; other players use their own sounds.

**Basic synth (original)** explicitly restores the old oscillator/synthetic-drum
mode. Missing/bad samples cause a visible error, never a secret synth fallback.
Full author, source, license, adaptation and pinned-revision information is in
[sound credits](public/sounds/CREDITS.md). Melodic samples are CC BY 3.0;
the TR-808 sample repository uses CC0 1.0.
Retain attribution when redistributing the sound files.

To restore missing audio files (not needed for normal use):

```powershell
node scripts\fetch-sounds.ts
```

Only the pinned public sources are used; blocked downloads must not be bypassed.
`public/sounds/manifest.json` records file sizes and SHA-256 values.

- Select a track on the left to see its **piano roll** or **drum grid**.
- The arrangement overview shows every lane on one shared timeline.
- Click an arrangement lane to select it and seek there.
- Previous/Next/First bar and the view selector page through the full project.
- Play/Pause/Stop, bar-range looping, mute, and solo control audition.
  Pause resumes within the chosen range; loop restarts from that range's start.
  Mute and solo update independent track gains live with a short 15 ms fade,
  without restarting voices, pausing, or resetting the shared playback clock.
  Muted tracks continue their silent scheduling, so unmuting can reveal the
  remainder of a sustained note. Multiple solo tracks are heard together;
  mute overrides solo on the same lane. Note/tempo/length edits still stop
  playback. A user gesture is required to start browser audio.

## Import either a whole file or one lane

**Import multitrack MIDI**:

1. Select a local `.mid`/`.midi` file.
2. Review every source track/channel/program part in the mapping dialog.
3. Assign it to Bass, Piano, Guitar, or Drums, or explicitly choose Skip.
4. Confirm. This replaces the current workspace and adopts the file's time
   signature and tempo map. The transport badge shows the imported meter.

Suggestions use source track names, channels, and General MIDI programs.
You can change every assignment, including drum files on nonstandard channels.
Multiple parts may be combined into a lane; extra parts are never silently
discarded. Source names are labels, not proof of the original instrument.
Sustain pedal (MIDI CC64) is imported by channel, even from a separate source
track. A pedal event affects only notes from its channel mapped to melodic
lanes; combining notes in a lane does not make dry notes use another channel's
pedal. Sustain is ignored on Drums.

**Import into track** replaces only the selected instrument lane.
Review which source parts to include. Notes retain their positions in quarter-note
units and velocities but use the **current workspace meter and tempo map**.
If the meters differ, the same notes may fall in different bars. The project may
extend to fit the file; the other lanes remain unchanged. Locked regions must be
unlocked before replacement/extension.

You can export drum MIDI from Drum Lab and import it into this editor's Drums
lane. There is no automatic project/AI synchronization between the two demos.

### What a MIDI file, source part, and editor track mean

These are different concepts:

- A `.mid` file is a container of timestamped musical/control events; it can
  contain a single part or several instruments together.
- Standard MIDI format 0 puts events in one physical track. Format 1 has
  synchronous physical tracks, often including a separate tempo/meta track.
  Either can contain events on multiple MIDI channels.
- A channel (1-16) is an event routing identifier, not inherently an instrument
  name. Under General MIDI, channel 10 conventionally carries percussion;
  programs select melodic patches on the other channels. Files may depart from
  that convention or leave all programs at the default piano.
- The import dialog groups notes by source physical track, channel, and program.
  Each row is a source part, not necessarily a separate file.
- Our four editor lanes are application-defined fixed instruments. Import
  mapping explicitly assigns those source parts to these lanes. The suggestions
  use names/programs/channel but are not authoritative instrument detection.

For a two-part chords-and-bass file, **Import multitrack MIDI** can map Chords
to Piano and Bass to Bass in one operation, adopting the file's tempo. The
other two lanes start empty because this replaces the session. **Import into
track** with Piano selected offers Piano or Skip for each source part; leaving
Bass on Skip means only the chords replace Piano. The existing editor Bass,
Guitar, and Drums are untouched. Choosing Piano for both source parts would
combine their notes on one piano-sounding lane.

There is no requirement in the MIDI standard to have one file per instrument,
nor does a MIDI file retain our entire editable workspace. Export all .mid
combines the four lanes; project JSON additionally preserves editor-only
locks, mute/solo, and note identities.

## Edit

- **Select / move**: click a note; drag to move in time or pitch.
- **Resize**: drag the right edge of a note.
- **Add**: double-click empty grid space, or choose Draw notes and click.
- **Delete**: right-click a note, click Delete note, or use Delete/Backspace
  when not typing into a field.
- Change pitch, start, duration, and velocity in the numeric inspector and
  click **Apply**. Inspector start/duration use quarter-note beats, zero-based
  for onset; bar labels elsewhere are one-based.
- Snap applies to mouse editing and can be disabled. Onset snapping starts at
  each bar; the **1 bar** note length follows the current time signature.
  Imported timing is not quantized beyond conversion to the 480-PPQ timebase.
- Undo/Redo (Ctrl+Z / Ctrl+Shift+Z) retains up to 40 edits during this session.
- Protect an inclusive bar range on the selected track. Notes overlapping
  protected time cannot be added, removed, moved, resized, or altered.
  Changing tempo/length while any region is protected is rejected.
  Unlock this track removes its locks; undo also restores lock changes.

The grid expands its pitch range to include all imported notes (0-127).
Drums show common General MIDI names and any additional imported note numbers.
Unknown/non-GM drum mappings are not guessed or rewritten: pitches survive,
but their synthesized audition sounds can be approximate.

## Save and export

- **Save project** downloads versioned JSON with notes/IDs, all four tracks,
  time signature, tempo map, sustain pedal, mute/solo, and protected regions.
- **Open project** restores that JSON. This is the editable project format.
- **Export all .mid** writes a synchronous multitrack Standard MIDI File with
  fixed instrument programs, a time signature, tempo events, and CC64 sustain.
- **Export track .mid** exports only the selected instrument, with the same
  project duration, time signature, tempo map, and silent regions. Export may
  use extra MIDI channels within a lane to preserve independent pedal behavior.
- MIDI export includes notes even when muted/not soloed. Mute/solo/locks are
  workspace-only settings; use JSON to preserve them.
- A browser localStorage backup is attempted after each edit/import.
  Storage failures are explicit and leave edits in memory; download JSON
  rather than relying on browser data. Undo/redo, playback range, selected
  note, and view settings are not persisted.
- Clearing site data removes the browser backup. Original imported files
  are never overwritten, uploaded, or stored in the repository by the app.

## Supported scope and limits

- Four fixed instrument lanes, one shared fixed meter and tempo map. Imports
  support 3/8, 3/4, 6/8 and other power-of-two denominators through 128 that
  fit 480 PPQ. Files and older project backups with no time signature default to
  4/4. The editor does not change the signature of an imported project.
- Standard MIDI formats 0/1 with PPQ timing; all melodic pitches and drum notes
  0-127, note duration/velocity, tempo changes, and declared silent tails.
- Imports normalize to 480 PPQ. Rounding is reported when source PPQ differs.
- Up to 2 MB per MIDI input, 128 source tracks, 250,000 source events,
  50,000 notes per project, 4096 tempo events, and 4096 bars.
  Limits fail explicitly, without silent cropping.
- Mid-file time-signature changes, SMPTE timing, and asynchronous format 2 are
  rejected.
- Sustain extends playback to pedal-up or a same-pitch retrigger without
  altering editable note lengths. Playback uses standard on/off behavior
  (64 or above means down); no half-pedal modeling or pedal editing is provided.
  Other controllers, pitch bends, aftertouch, SysEx, and most metadata are
  omitted. Fixed sound assignments replace source programs.
- Same-pitch overlaps on import pair note-offs in FIFO order, with warnings.
  Export adds same-instrument overlap layers only when needed to preserve
  otherwise ambiguous nested durations. These are still four logical editor
  lanes even if the exported MIDI needs extra physical tracks.
- Studio mode uses the local recorded bank with pitch shifting and envelopes;
  Basic synth uses oscillator voices. Physical speaker quality needs human judgment.
- No waveform/audio tracks, recording, plugin hosting, effects rack, score
  notation, collaborative accounts, or LLM generation in this demo.

## Implementation and validation

Plain TypeScript/HTML/CSS, SVG views, native Web Audio, Node HTTP/static serving,
and a scoped general MIDI adapter. Node strips erasable TypeScript when serving
browser modules; there is no bundle/build step or third-party dependency.
The experimental stripping warning from Node is expected, not a type check.
VS Code reported no diagnostics in the new source files.

Run the focused tests from this directory:

```powershell
node --test '..\..\tests\midi_editor\*.test.mjs'
```

The tests cover all-four/per-lane MIDI round trips, overlapping same-pitch notes,
fixed-meter and sustain-pedal import and round trips, tempo maps,
mapping/merging/skipping, per-lane isolation, JSON state, protection,
undo/redo, invalid data, running status/PPQ conversion, and the isolated server.
The sample tests additionally verify all 40 MIDI assets against their compositions,
instrument isolation, shared per-set timing, distinct musical sections,
and bounded download routes. Sound tests verify hashes/provenance for all
33 assets, sampled voice transposition/envelopes, and explicit load failure.

Browser checks exercised all four nonzero finite audio signals, playback/
pause/range-loop/stop, all lane views, actual pointer move/draw/resize/delete,
numeric velocity changes, protected-edit rejection, undo/redo, mute/solo,
whole-file mapping, a real public drum-file lane import, MIDI Blob export,
project JSON restore, refresh persistence, and narrow-screen layout.
Synthetic test edits were replaced by the clean demo session before handoff.
Showcase checks ran on isolated port 5177 without changing the user's existing
project: all four showcases loaded and started in sampled mode, live solo
continued, all 33 assets decoded locally, four sample voices rendered finite
nonzero audio, and a mixed neo-soul excerpt rendered below clipping. Basic/
Studio switching worked and no external resources were fetched during playback.
These checks do not replace a producer's subjective listening evaluation.
