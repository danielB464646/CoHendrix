import { PPQ, MAX_BARS, TRACKS, DRUM_NAMES, History, demoProject, emptyProject, formatMeter, lane,
  noteName, projectEnd, readProject, sameMeter, ticksPerBar, ticksPerBeat, trackId, type Note, type Project, type TrackId } from "./model.ts";
import { applyImport, exportMidi, parseMidi, type ParsedMidi } from "./midi.ts";
import { Player } from "./audio.ts";
import { SAMPLES, sampleId, samplePath } from "./samples.ts";

function get<T extends Element>(id: string, type: { new(): T }): T {
  const node = document.getElementById(id);
  if (!(node instanceof type)) throw new Error(`Missing editor control: ${id}`);
  return node;
}
get("app", HTMLDivElement).innerHTML = `
<header><a class="brand" href="/"><span>CH</span><strong>CoHendrix <small>/ MIDI WORKSPACE</small></strong></a><span class="local-badge">DEMO / LOCAL ONLY</span></header>
<main>
  <section class="intro"><div><p class="eyebrow">FOUR INSTRUMENTS. ONE TIMELINE.</p><h1>A small space for your MIDI.</h1><p>Arrange, inspect, and edit bass, piano, guitar, and drums. No DAW needed.</p></div><div class="sound-note">Recorded instrument samples / electronic drum kit<br><span>Locally bundled. No AI requests or file uploads.</span><br><a href="/sounds/CREDITS.md" target="_blank" rel="noreferrer">Sound credits & licenses</a></div></section>
  <section class="panel project-toolbar">
    <label class="project-name">Session name<input id="project-name" maxlength="120" /></label>
    <div class="file-actions"><button id="new-project">New</button><button id="load-demo">Demo session</button><label class="button">Open project<input id="open-project" type="file" accept=".json" /></label><button id="save-project">Save project</button><label class="button">Import multitrack MIDI<input id="import-project" type="file" accept=".mid,.midi" /></label><button id="export-project" class="accent-button">Export all .mid</button></div>
  </section>
  <section class="panel samples-panel" aria-label="Original MIDI sample library">
    <div><p class="eyebrow">ORIGINAL COMPOSITIONS / LOCAL MIDI</p><h2>Showcases & starter sets</h2><p class="hint">32-bar showcases have an opening, main section, breakdown/bridge, and final return. Each set also has four separate instrument files.</p></div>
    <label>Choose a set<select id="sample-set">${SAMPLES.map(sample => `<option value="${sample.id}">${sample.name} / ${sample.bars} bars / ${sample.bpm} BPM</option>`).join("")}</select></label>
    <p id="sample-description" class="hint"></p>
    <div class="file-actions"><button id="sample-project">Load full arrangement</button><button id="sample-track">Load sample into selected track</button><a id="sample-download" class="button" download>Download set's multitrack MIDI</a></div>
  </section>
  <section class="panel transport">
    <div class="transport-buttons"><button id="play" class="primary">&#9654; Play</button><button id="pause" disabled>Pause</button><button id="stop" disabled>&#9632; Stop</button><output id="position">1 : 1.00</output></div>
    <div class="transport-settings"><label>Sound bank<select id="sound-bank"><option value="sampled">Studio samples (local)</option><option value="synth">Basic synth (original)</option></select></label><label>Initial BPM<input id="tempo" type="number" min="20" max="300" step="0.01" /></label><span id="tempo-info"></span><label>Project bars<input id="project-bars" type="number" min="1" max="${MAX_BARS}" /></label><output id="meter" class="pill" aria-label="Time signature"></output><label class="checkbox"><input id="loop" type="checkbox" checked />Loop</label><label>From bar<input id="loop-start" type="number" min="1" value="1" /></label><label>Through bar<input id="loop-end" type="number" min="1" value="8" /></label></div>
  </section>
  <div id="error" role="alert" hidden></div>
  <p id="status" role="status" aria-live="polite">Demo session loaded. Press Play to hear all four instruments.</p>
  <div class="workspace">
    <aside class="panel tracks-panel"><p class="eyebrow">INSTRUMENT TRACKS</p><div id="tracks"></div><p class="hint">M = mute &nbsp; S = solo<br>Import replaces only the selected lane. Each lane uses its fixed sound.</p><div class="file-actions track-files"><label class="button">Import into track<input id="import-track" type="file" accept=".mid,.midi" /></label><button id="export-track">Export track .mid</button></div></aside>
    <div class="edit-column">
      <section class="panel overview-panel"><div class="section-title"><h2>Arrangement</h2><span id="arrangement-info"></span></div><svg id="overview" role="img" aria-label="Four-track arrangement overview"></svg><p class="hint">Click a lane to select it and seek to that position. The highlighted area is the editor viewport.</p></section>
      <section class="panel editor-panel">
        <div class="section-title"><div><p id="lane-eyebrow" class="eyebrow"></p><h2 id="editor-title">Piano roll</h2></div><div class="history-buttons"><button id="undo">Undo</button><button id="redo">Redo</button></div></div>
        <div class="editor-toolbar"><label>Tool<select id="tool"><option value="select">Select / move</option><option value="draw">Draw notes</option></select></label><label>Snap<select id="snap"><option value="120">1/16</option><option value="240">1/8</option><option value="480">1/4</option><option value="60">1/32</option><option value="0">Off</option></select></label><label>New note length<select id="note-length"><option value="120">1/16</option><option value="240">1/8</option><option value="480" selected>1/4</option><option value="960">1/2</option><option value="bar">1 bar</option></select></label><label>View<select id="view-bars"><option value="1">1 bar</option><option value="2">2 bars</option><option value="4" selected>4 bars</option><option value="8">8 bars</option></select></label><button id="previous">Previous</button><label>First bar<input id="view-start" type="number" min="1" value="1" /></label><button id="next">Next</button><label class="checkbox"><input id="follow" type="checkbox" checked />Follow</label></div>
        <div class="grid-scroll" id="grid-scroll"><svg id="note-grid" role="img" aria-label="Selected track MIDI note editor" tabindex="0"></svg></div>
        <div class="editor-hint"><span>Double-click empty space to add. Drag a note to move; drag its right edge to resize. Right-click or Delete removes it.</span><span id="view-label"></span></div>
      </section>
      <section class="panel note-panel"><div class="section-title"><h2>Selected note</h2><span id="selected-description">Select a note in the grid</span></div><div class="note-fields"><label>Pitch (0-127)<input id="note-pitch" type="number" min="0" max="127" /></label><label>Start (quarter-note beats, zero-based)<input id="note-start" type="number" min="0" step="0.25" /></label><label>Duration (beats)<input id="note-duration" type="number" min="0.002083333" step="0.25" /></label><label>Velocity<input id="note-velocity" type="number" min="1" max="127" value="90" /></label><button id="apply-note">Apply</button><button id="delete-note" class="danger">Delete note</button></div></section>
      <section class="panel locks-panel"><div class="section-title"><h2>Protect part of this track</h2><span>Local editing protection / saved in project JSON</span></div><div class="lock-fields"><label>From bar<input id="lock-start" type="number" min="1" value="1" /></label><label>Through bar<input id="lock-end" type="number" min="1" value="2" /></label><button id="lock-region">Protect region</button><button id="unlock-track">Unlock this track</button><span id="locks-summary"></span></div></section>
    </div>
  </div>
  <footer>NOT A FULL DAW <span>Notes, velocity, sustain pedal, fixed time signatures, and tempo maps. Audio tracks, plugins, and Gemini integration are outside this editor demo.</span><a href="/sounds/CREDITS.md" target="_blank" rel="noreferrer">Sound credits</a></footer>
</main>
<dialog id="import-dialog"><form id="import-form"><p class="eyebrow">MAP MIDI PARTS</p><h2 id="import-title">Import MIDI</h2><p id="import-explanation"></p><div class="mapping-scroll"><table><thead><tr><th>Source part</th><th>Notes</th><th>Destination</th></tr></thead><tbody id="mapping"></tbody></table></div><div id="import-warnings"></div><p id="import-error" role="alert" hidden></p><div class="dialog-actions"><button type="button" id="cancel-import">Cancel</button><button type="submit" class="primary">Import mapped parts</button></div></form></dialog>`;

let history = new History(demoProject());
let selectedTrack: TrackId = "piano", selectedNote: string | undefined;
let viewStart = 1, position = 0, playing = false, dirty = false, generation = 0;
const player = new Player("sampled");
let pendingImport: { parsed: ParsedMidi; target?: TrackId } | undefined;
const STORAGE = "cohendrix-midi-editor-project-v1";
const grid = get("note-grid", SVGSVGElement);
const overview = get("overview", SVGSVGElement);
let drag: { id: string; note: Note; point: DOMPoint; resize: boolean; preview: Note; pointerId: number } | undefined;
const project = () => history.project;
const barTicks = () => ticksPerBar(project().meter);
function notify(text: string): void { get("status", HTMLParagraphElement).textContent = text; get("error", HTMLDivElement).hidden = true; }
function report(error: unknown): void {
  console.error(error);
  const box = get("error", HTMLDivElement); box.textContent = error instanceof Error ? error.message : String(error); box.hidden = false;
}
function stop(reset = true): void {
  generation++; player.stop(); playing = false;
  get("play", HTMLButtonElement).disabled = false; get("pause", HTMLButtonElement).disabled = true; get("stop", HTMLButtonElement).disabled = true;
  if (reset) position = Math.max(0, (Number(get("loop-start", HTMLInputElement).value) - 1) * barTicks());
  updatePosition();
}
function stash(): void {
  dirty = true;
  try { localStorage.setItem(STORAGE, JSON.stringify(project())); }
  catch (error) { console.error("Local project backup failed:", error); report(new Error("Edit kept in memory, but browser backup failed. Use Save project now.")); }
}
function commit(change: (draft: Project) => void, message: string, mixOnly = false): void {
  if (!mixOnly) stop(false);
  history.commit(change);
  if (mixOnly) player.setMix(project());
  render(); notify(message); stash();
}
function protectRange(): { start: number; end: number } {
  const first = Number(get("lock-start", HTMLInputElement).value), last = Number(get("lock-end", HTMLInputElement).value);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > project().bars) throw new Error("Choose a protected bar range inside the project.");
  return { start: (first - 1) * barTicks(), end: last * barTicks() };
}
function visible() {
  viewStart = Math.min(Math.max(1, viewStart), project().bars);
  const bars = Math.min(Number(get("view-bars", HTMLSelectElement).value), project().bars - viewStart + 1);
  const length = barTicks();
  return { bars, start: (viewStart - 1) * length, end: (viewStart - 1 + bars) * length, width: Math.max(860, bars * 220 + 100), left: 100, top: 30, row: 21 };
}
function pitches(): number[] {
  const definition = TRACKS.find(track => track.id === selectedTrack)!;
  const notes = lane(project(), selectedTrack).notes;
  if (selectedTrack === "drums") return [...new Set([...Object.keys(DRUM_NAMES).map(Number), ...notes.map(note => note.pitch)])].sort((a, b) => b - a);
  let low: number = definition.low, high: number = definition.high;
  for (const note of notes) { low = Math.min(low, note.pitch); high = Math.max(high, note.pitch); }
  return Array.from({ length: high - low + 1 }, (_, index) => high - index);
}
function xAt(tick: number): number { const v = visible(); return v.left + (tick - v.start) / (v.end - v.start) * (v.width - v.left - 10); }
function gridPoint(event: MouseEvent | PointerEvent): DOMPoint {
  const matrix = grid.getScreenCTM();
  if (!matrix) throw new Error("Editor grid is not visible.");
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
}
function snapTick(tick: number): number {
  const size = Number(get("snap", HTMLSelectElement).value) || 1; return Math.round(tick / size) * size;
}
function snapOnset(tick: number): number {
  const length = barTicks(), start = Math.floor(tick / length) * length;
  return start + Math.min(length, snapTick(tick - start));
}
function drawGrid(): void {
  const v = visible(), rows = pitches(), track = lane(project(), selectedTrack), color = TRACKS.find(track => track.id === selectedTrack)!.color;
  const height = v.top + rows.length * v.row;
  grid.setAttribute("viewBox", `0 0 ${v.width} ${height}`); grid.setAttribute("width", String(v.width)); grid.setAttribute("height", String(height));
  const parts: string[] = [`<title>${selectedTrack}: ${track.notes.length} notes. Bars ${viewStart}-${viewStart + v.bars - 1}.</title>`];
  rows.forEach((pitch, index) => {
    const y = v.top + index * v.row;
    const black = [1, 3, 6, 8, 10].includes(pitch % 12);
    parts.push(`<rect x="0" y="${y}" width="${v.width}" height="${v.row}" fill="${black && selectedTrack !== "drums" ? "#111b20" : "#182329"}"/><line x1="0" x2="${v.width}" y1="${y + v.row}" y2="${y + v.row}" stroke="#24333a"/>`);
    const label = selectedTrack === "drums" ? DRUM_NAMES[pitch] ?? `Drum ${pitch}` : noteName(pitch);
    parts.push(`<text x="8" y="${y + 14}" font-size="${selectedTrack === "drums" ? 9 : 11}" fill="${pitch % 12 === 0 ? "#d2e7dc" : "#8fa7a3"}">${label}</text>`);
  });
  for (const lock of track.locks) {
    const start = Math.max(v.start, lock.start), end = Math.min(v.end, lock.end);
    if (end > start) parts.push(`<rect class="protected-range" x="${xAt(start)}" y="${v.top}" width="${xAt(end) - xAt(start)}" height="${height - v.top}" fill="#b9a2d2" opacity=".14" pointer-events="none"/>`);
  }
  const meter = project().meter, beat = ticksPerBeat(meter), length = barTicks();
  const subdivision = meter.numerator <= 8 ? Math.min(120, beat) : beat * Math.ceil(meter.numerator / 16);
  for (let bar = 0; bar <= v.bars; bar++) {
    const start = v.start + bar * length;
    const barX = xAt(start);
    parts.push(`<line x1="${barX}" x2="${barX}" y1="${v.top}" y2="${height}" stroke="#70827d"/>`);
    if (bar === v.bars) break;
    parts.push(`<text x="${barX + 4}" y="19" font-size="10" fill="#d1e3d8">BAR ${viewStart + bar}</text>`);
    for (let offset = subdivision; offset < length; offset += subdivision) {
      const x = xAt(start + offset), onBeat = offset % beat === 0;
      parts.push(`<line x1="${x}" x2="${x}" y1="${v.top}" y2="${height}" stroke="${onBeat ? "#3d5354" : "#26383c"}"/>`);
      if (onBeat && meter.numerator <= 8) parts.push(`<text x="${x + 4}" y="19" font-size="10" fill="#7c9691">${offset / beat + 1}</text>`);
    }
  }
  track.notes.forEach((note, index) => {
    if (note.tick >= v.end || note.tick + note.duration <= v.start) return;
    const y = v.top + rows.indexOf(note.pitch) * v.row + 3;
    const x = Math.max(v.left, xAt(note.tick)), width = Math.max(3, Math.min(v.width - 10, xAt(note.tick + note.duration)) - x);
    const locked = track.locks.some(range => note.tick < range.end && note.tick + note.duration > range.start);
    parts.push(`<g data-note="${index}"><rect class="midi-note" x="${x}" y="${y}" width="${width}" height="${v.row - 6}" rx="3" fill="${color}" opacity="${0.4 + note.velocity / 127 * 0.6}" stroke="${note.id === selectedNote ? "#fff" : locked ? "#c4a4e7" : color}" stroke-width="${note.id === selectedNote ? 2 : 1}"/><title>${noteName(note.pitch)} / tick ${note.tick} / duration ${note.duration} / velocity ${note.velocity}${locked ? " / protected" : ""}</title></g>`);
  });
  parts.push(`<rect id="note-ghost" x="0" y="0" width="1" height="${v.row - 6}" fill="${color}" opacity=".5" stroke="white" visibility="hidden" pointer-events="none"/><line id="editor-playhead" x1="0" x2="0" y1="${v.top}" y2="${height}" stroke="#fff4cc" stroke-width="2" visibility="hidden" pointer-events="none"/>`);
  grid.innerHTML = parts.join("");
  get("view-start", HTMLInputElement).value = String(viewStart);
  get("view-label", HTMLSpanElement).textContent = `Bars ${viewStart}-${viewStart + v.bars - 1} / ${project().bars}`;
  get("previous", HTMLButtonElement).disabled = viewStart === 1;
  get("next", HTMLButtonElement).disabled = v.end >= projectEnd(project());
  updatePosition();
}
function drawOverview(): void {
  const width = 1000, height = 184, left = 20, plot = 960;
  const end = projectEnd(project()), x = (tick: number) => left + tick / end * plot;
  const v = visible(), parts = [`<rect x="${x(v.start)}" y="22" width="${x(v.end) - x(v.start)}" height="152" fill="#9bd1b2" opacity=".07"/>`];
  const step = Math.max(1, Math.ceil(project().bars / 16));
  for (let bar = 0; bar < project().bars; bar += step) parts.push(`<text x="${x(bar * barTicks())}" y="13" fill="#8ca29d" font-size="10">${bar + 1}</text>`);
  project().tracks.forEach((track, index) => {
    const y = 26 + index * 36, definition = TRACKS[index]!;
    parts.push(`<rect data-lane="${track.id}" x="0" y="${y - 5}" width="${width}" height="35" rx="4" fill="${track.id === selectedTrack ? "#253b37" : "#17242a"}"/>`);
    for (const lock of track.locks) parts.push(`<rect x="${x(lock.start)}" y="${y - 5}" width="${Math.max(1, x(lock.end) - x(lock.start))}" height="35" fill="#b49ad9" opacity=".18" pointer-events="none"/>`);
    for (const note of track.notes) {
      parts.push(`<rect x="${x(note.tick)}" y="${y + (127 - note.pitch) / 127 * 20}" width="${Math.max(1, x(note.tick + note.duration) - x(note.tick))}" height="3" fill="${definition.color}" opacity="${track.mute ? 0.2 : 0.7}" pointer-events="none"/>`);
    }
  });
  parts.push(`<line id="overview-playhead" x1="20" x2="20" y1="20" y2="174" stroke="#fff4cc" stroke-width="2" pointer-events="none"/>`);
  overview.setAttribute("viewBox", `0 0 ${width} ${height}`); overview.innerHTML = parts.join("");
  get("arrangement-info", HTMLSpanElement).textContent = `${project().bars} bars / ${project().tracks.reduce((sum, track) => sum + track.notes.length, 0)} notes`;
}
function renderTracks(): void {
  const container = get("tracks", HTMLDivElement); container.replaceChildren();
  for (const definition of TRACKS) {
    const track = lane(project(), definition.id), card = document.createElement("div");
    card.className = `track-card track-${track.id}${track.id === selectedTrack ? " active" : ""}`;
    const select = document.createElement("button"); select.className = "track-select";
    select.textContent = definition.name; select.setAttribute("aria-label", `Select ${definition.name} track`);
    select.setAttribute("aria-pressed", String(track.id === selectedTrack));
    select.onclick = () => { selectedTrack = track.id; selectedNote = undefined; render(); };
    const detail = document.createElement("span"); detail.textContent = `${track.notes.length} notes${track.pedal.length ? " / sustain pedal" : ""}${track.locks.length ? " / protected" : ""}`;
    const controls = document.createElement("div"); controls.className = "track-controls";
    for (const kind of ["mute", "solo"] as const) {
      const button = document.createElement("button"); button.textContent = kind === "mute" ? "M" : "S";
      button.setAttribute("aria-label", `${kind} ${definition.name}`); button.setAttribute("aria-pressed", String(track[kind]));
      button.onclick = () => { try { commit(draft => { lane(draft, track.id)[kind] = !track[kind]; }, `${definition.name} ${kind} ${track[kind] ? "off" : "on"}.`, true); } catch (error) { report(error); } };
      controls.append(button);
    }
    card.append(select, detail, controls); container.append(card);
  }
}
function renderInspector(): void {
  const note = lane(project(), selectedTrack).notes.find(note => note.id === selectedNote);
  for (const id of ["note-pitch", "note-start", "note-duration", "note-velocity"]) get(id, HTMLInputElement).disabled = !note;
  get("apply-note", HTMLButtonElement).disabled = !note; get("delete-note", HTMLButtonElement).disabled = !note;
  get("selected-description", HTMLSpanElement).textContent = note
    ? `${selectedTrack === "drums" ? DRUM_NAMES[note.pitch] ?? "Drum" : noteName(note.pitch)} / bar ${Math.floor(note.tick / barTicks()) + 1}`
    : "Select a note in the grid";
  get("note-pitch", HTMLInputElement).value = note ? String(note.pitch) : "";
  get("note-start", HTMLInputElement).value = note ? String(note.tick / PPQ) : "";
  get("note-duration", HTMLInputElement).value = note ? String(note.duration / PPQ) : "";
  get("note-velocity", HTMLInputElement).value = note ? String(note.velocity) : "90";
}
function render(): void {
  get("project-name", HTMLInputElement).value = project().name;
  get("tempo", HTMLInputElement).value = String(Math.round(60000000 / project().tempos[0]!.us * 100) / 100);
  get("tempo-info", HTMLSpanElement).textContent = project().tempos.length > 1 ? `${project().tempos.length} tempo events retained` : "Constant tempo";
  get("project-bars", HTMLInputElement).value = String(project().bars);
  get("meter", HTMLOutputElement).textContent = formatMeter(project().meter);
  for (const id of ["view-start", "loop-start", "loop-end", "lock-start", "lock-end"]) get(id, HTMLInputElement).max = String(project().bars);
  if (Number(get("loop-end", HTMLInputElement).value) > project().bars) get("loop-end", HTMLInputElement).value = String(project().bars);
  const definition = TRACKS.find(track => track.id === selectedTrack)!;
  get("lane-eyebrow", HTMLParagraphElement).textContent = `${definition.name.toUpperCase()} / FIXED SOUND`;
  get("editor-title", HTMLHeadingElement).textContent = selectedTrack === "drums" ? "Drum grid" : "Piano roll";
  get("undo", HTMLButtonElement).disabled = !history.canUndo; get("redo", HTMLButtonElement).disabled = !history.canRedo;
  get("locks-summary", HTMLSpanElement).textContent = lane(project(), selectedTrack).locks
    .map(range => `Bars ${range.start / barTicks() + 1}-${range.end / barTicks()}`).join("; ") || "No protected regions";
  renderTracks(); drawOverview(); drawGrid(); renderInspector();
}
function updatePosition(): void {
  const end = projectEnd(project()), length = barTicks(), tick = Math.max(0, Math.min(end, position)), v = visible();
  get("position", HTMLOutputElement).textContent = `${Math.floor(tick / length) + 1} : ${(tick % length / ticksPerBeat(project().meter) + 1).toFixed(2)}`;
  const cursor = document.getElementById("editor-playhead"), x = xAt(tick);
  cursor?.setAttribute("x1", String(x)); cursor?.setAttribute("x2", String(x));
  cursor?.setAttribute("visibility", tick >= v.start && tick <= v.end ? "visible" : "hidden");
  const overview = document.getElementById("overview-playhead"), overviewX = 20 + tick / end * 960;
  overview?.setAttribute("x1", String(overviewX)); overview?.setAttribute("x2", String(overviewX));
}
function noteFromEvent(event: MouseEvent | PointerEvent): Note | undefined {
  const target = event.target;
  const group = target instanceof Element ? target.closest("[data-note]") : undefined;
  if (!group) return undefined;
  return lane(project(), selectedTrack).notes[Number(group.getAttribute("data-note"))];
}
function addNote(point: DOMPoint): void {
  const v = visible(), rows = pitches();
  if (point.x < v.left || point.y < v.top) return;
  const pitch = rows[Math.floor((point.y - v.top) / v.row)]; if (pitch === undefined) return;
  const tick = snapOnset(v.start + (point.x - v.left) / (v.width - v.left - 10) * (v.end - v.start));
  const end = projectEnd(project());
  if (tick >= end || tick < 0) return;
  const chosen = get("note-length", HTMLSelectElement).value;
  const track = lane(project(), selectedTrack);
  const pedalChannel = track.pedal[0]?.channel;
  const inheritsPedal = pedalChannel !== undefined && track.pedal.every(event => event.channel === pedalChannel)
    && track.notes.every(note => note.pedalChannel === pedalChannel);
  const note: Note = { id: crypto.randomUUID(), pitch, tick,
    duration: Math.min(chosen === "bar" ? barTicks() : Number(chosen), end - tick), velocity: 90,
    ...(inheritsPedal ? { pedalChannel } : {}) };
  selectedNote = note.id; commit(draft => lane(draft, selectedTrack).notes.push(note), "Note added.");
}
function deleteSelected(): void {
  if (!selectedNote) return;
  const id = selectedNote;
  commit(draft => { lane(draft, selectedTrack).notes = lane(draft, selectedTrack).notes.filter(note => note.id !== id); }, "Note deleted.");
  selectedNote = undefined; renderInspector();
}
grid.addEventListener("pointerdown", (event: Event) => {
  if (!(event instanceof PointerEvent) || event.button !== 0) return;
  try {
    const point = gridPoint(event), note = noteFromEvent(event);
    if (!note) {
      selectedNote = undefined; renderInspector();
      if (get("tool", HTMLSelectElement).value === "draw") addNote(point);
      return;
    }
    stop(false); selectedNote = note.id;
    drag = { id: note.id, note: { ...note }, point, resize: Math.abs(point.x - xAt(note.tick + note.duration)) <= 9,
      preview: { ...note }, pointerId: event.pointerId };
    drawGrid(); renderInspector();
    grid.setPointerCapture(event.pointerId); event.preventDefault();
  } catch (error) { report(error); }
});
grid.addEventListener("pointermove", (event: Event) => {
  if (!(event instanceof PointerEvent) || !drag || event.pointerId !== drag.pointerId) return;
  const point = gridPoint(event), v = visible(), rows = pitches();
  const delta = (point.x - drag.point.x) / (v.width - v.left - 10) * (v.end - v.start);
  const preview = { ...drag.note };
  const end = projectEnd(project());
  if (drag.resize) preview.duration = Math.max(1, Math.min(end - preview.tick, snapTick(drag.note.duration + delta)));
  else {
    preview.tick = Math.max(0, Math.min(end - preview.duration, snapOnset(drag.note.tick + delta)));
    if (selectedTrack !== "drums") preview.pitch = Math.max(0, Math.min(127, drag.note.pitch - Math.round((point.y - drag.point.y) / v.row)));
    else preview.pitch = rows[Math.max(0, Math.min(rows.length - 1, rows.indexOf(drag.note.pitch) + Math.round((point.y - drag.point.y) / v.row)))]!;
  }
  drag.preview = preview;
  const ghost = document.getElementById("note-ghost")!;
  const row = rows.indexOf(preview.pitch);
  ghost.setAttribute("x", String(xAt(preview.tick))); ghost.setAttribute("y", String(v.top + row * v.row + 3));
  ghost.setAttribute("width", String(Math.max(3, xAt(preview.tick + preview.duration) - xAt(preview.tick))));
  ghost.setAttribute("visibility", row >= 0 ? "visible" : "hidden");
});
grid.addEventListener("pointerup", (event: Event) => {
  if (!(event instanceof PointerEvent) || !drag) return;
  const change = drag; drag = undefined;
  if (grid.hasPointerCapture(event.pointerId)) grid.releasePointerCapture(event.pointerId);
  try {
    commit(draft => {
      const note = lane(draft, selectedTrack).notes.find(note => note.id === change.id);
      if (!note) throw new Error("The selected note no longer exists.");
      Object.assign(note, change.preview);
    }, change.resize ? "Note resized." : "Note moved.");
  } catch (error) { render(); report(error); }
});
grid.addEventListener("pointercancel", () => { drag = undefined; drawGrid(); });
grid.addEventListener("dblclick", (event: Event) => {
  if (!(event instanceof MouseEvent) || noteFromEvent(event) || get("tool", HTMLSelectElement).value === "draw") return;
  try { addNote(gridPoint(event)); } catch (error) { report(error); }
});
grid.addEventListener("contextmenu", (event: Event) => {
  if (!(event instanceof MouseEvent)) return;
  event.preventDefault(); const note = noteFromEvent(event); if (!note) return;
  try { selectedNote = note.id; deleteSelected(); } catch (error) { report(error); }
});
overview.addEventListener("click", event => {
  if (!(event instanceof MouseEvent)) return;
  const matrix = overview.getScreenCTM(); if (!matrix) return;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  const index = Math.max(0, Math.min(3, Math.floor((point.y - 21) / 36)));
  selectedTrack = TRACKS[index]!.id; selectedNote = undefined;
  const end = projectEnd(project());
  stop(false); position = Math.max(0, Math.min(end - 1, Math.round((point.x - 20) / 960 * end)));
  viewStart = Math.floor(position / barTicks()) + 1; render();
});
function button(id: string, action: () => void): void {
  get(id, HTMLButtonElement).addEventListener("click", () => { try { action(); } catch (error) { report(error); } });
}
button("apply-note", () => {
  if (!selectedNote) return;
  const id = selectedNote;
  commit(draft => {
    const note = lane(draft, selectedTrack).notes.find(note => note.id === id)!;
    Object.assign(note, { pitch: Number(get("note-pitch", HTMLInputElement).value),
      tick: Math.round(Number(get("note-start", HTMLInputElement).value) * PPQ),
      duration: Math.round(Number(get("note-duration", HTMLInputElement).value) * PPQ),
      velocity: Number(get("note-velocity", HTMLInputElement).value) });
  }, "Note values updated.");
});
button("delete-note", deleteSelected);
for (const kind of ["undo", "redo"] as const) button(kind, () => {
  stop(false); history[kind](); selectedNote = undefined; render(); notify(kind === "undo" ? "Change undone." : "Change restored."); stash();
});
button("previous", () => { viewStart = Math.max(1, viewStart - Number(get("view-bars", HTMLSelectElement).value)); drawOverview(); drawGrid(); });
button("next", () => { viewStart = Math.min(project().bars, viewStart + Number(get("view-bars", HTMLSelectElement).value)); drawOverview(); drawGrid(); });
get("view-bars", HTMLSelectElement).addEventListener("change", () => { drawOverview(); drawGrid(); });
get("view-start", HTMLInputElement).addEventListener("change", () => {
  try {
    const bar = Number(get("view-start", HTMLInputElement).value);
    if (!Number.isInteger(bar) || bar < 1 || bar > project().bars) throw new Error("Choose a visible bar within the project.");
    viewStart = bar; drawOverview(); drawGrid();
  } catch (error) { report(error); }
});
button("lock-region", () => { const range = protectRange(); commit(draft => lane(draft, selectedTrack).locks.push(range), "Region protected. Notes overlapping it cannot be edited."); });
button("unlock-track", () => commit(draft => { lane(draft, selectedTrack).locks = []; }, "Selected track unlocked."));
get("project-name", HTMLInputElement).addEventListener("change", () => {
  try { commit(draft => { draft.name = get("project-name", HTMLInputElement).value; }, "Session renamed."); } catch (error) { render(); report(error); }
});
get("tempo", HTMLInputElement).addEventListener("change", () => {
  try {
    const bpm = Number(get("tempo", HTMLInputElement).value);
    if (!Number.isFinite(bpm) || bpm < 20 || bpm > 300) throw new Error("Enter BPM between 20 and 300.");
    commit(draft => { draft.tempos[0]!.us = Math.round(60000000 / bpm); }, "Initial tempo updated. Later tempo changes, if any, are preserved.");
  } catch (error) { render(); report(error); }
});
get("project-bars", HTMLInputElement).addEventListener("change", () => {
  try { commit(draft => { draft.bars = Number(get("project-bars", HTMLInputElement).value); }, "Project length updated. Notes were not truncated."); }
  catch (error) { render(); report(error); }
});
get("play", HTMLButtonElement).addEventListener("click", () => {
  void (async () => {
    const first = Number(get("loop-start", HTMLInputElement).value), last = Number(get("loop-end", HTMLInputElement).value);
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > project().bars) throw new Error("Choose a valid playback bar range.");
    const length = barTicks(), from = (first - 1) * length, end = last * length;
    if (position < from || position >= end) position = from;
    const version = ++generation; playing = true;
    notify(get("sound-bank", HTMLSelectElement).value === "sampled" ? "Preparing local instrument samples (first play may take a moment)..." : "Starting Basic synth...");
    get("play", HTMLButtonElement).disabled = true; get("pause", HTMLButtonElement).disabled = false; get("stop", HTMLButtonElement).disabled = false;
    await player.play(project(), position, end, get("loop", HTMLInputElement).checked, tick => {
      if (generation !== version) return; position = tick;
      const bar = Math.floor(tick / length) + 1, v = visible();
      if (get("follow", HTMLInputElement).checked && (tick < v.start || tick >= v.end)) {
        viewStart = Math.floor((bar - 1) / Number(get("view-bars", HTMLSelectElement).value)) * Number(get("view-bars", HTMLSelectElement).value) + 1;
        drawGrid(); drawOverview();
      }
      updatePosition();
    }, () => { if (version === generation) stop(false); }, from);
    if (version === generation) notify(`${get("sound-bank", HTMLSelectElement).value === "sampled" ? "Playing recorded piano, bass and guitar with a sampled electronic TR-808 kit." : "Playing Basic synth."} Mute/solo mix live; note, tempo, and length edits stop playback.`);
  })().catch(error => { stop(false); report(error); });
});
button("pause", () => { stop(false); notify("Paused. Play resumes from this position."); });
get("sound-bank", HTMLSelectElement).addEventListener("change", () => {
  const mode = get("sound-bank", HTMLSelectElement).value;
  if (mode !== "sampled" && mode !== "synth") { report(new Error("Unknown sound bank.")); return; }
  stop(false); player.setSoundMode(mode);
  notify(mode === "sampled" ? "Studio samples selected. Sounds load from this computer, not a CDN." : "Basic synth selected explicitly.");
});
button("stop", () => { stop(); notify("Stopped."); });
for (const id of ["loop", "loop-start", "loop-end"]) document.getElementById(id)!.addEventListener("change", () => stop());
function download(bytes: BlobPart, type: string, name: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type })), anchor = document.createElement("a");
  anchor.href = url; anchor.download = name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 3000);
}
button("save-project", () => { download(JSON.stringify(project(), null, 2), "application/json", "cohendrix-project.json"); dirty = false; notify("Project JSON downloaded, including notes, sustain pedal, time signature, tempo changes, locks, mute and solo."); });
for (const [id, only] of [["export-project", false], ["export-track", true]] as const) button(id, () => {
  const bytes = exportMidi(project(), only ? selectedTrack : undefined);
  const buffer = new ArrayBuffer(bytes.length); new Uint8Array(buffer).set(bytes);
  download(buffer, "audio/midi", only ? `cohendrix-${selectedTrack}.mid` : "cohendrix-project.mid");
  notify(`MIDI exported in ${formatMeter(project().meter)} with fixed instruments and tempo map. Mute/solo/locks do not filter MIDI export.`);
});
function replaceProject(next: Project): void {
  stop(); history = new History(next); selectedNote = undefined; viewStart = 1; position = 0;
  get("loop-start", HTMLInputElement).value = "1"; get("loop-end", HTMLInputElement).value = String(next.bars);
  render(); stash();
}
function confirmReplace(): boolean { return !dirty || window.confirm("Replace this session? A local browser backup exists, but use Save project for a portable copy."); }
button("new-project", () => { if (confirmReplace()) { replaceProject(emptyProject()); notify("Empty four-track session created."); } });
button("load-demo", () => { if (confirmReplace()) { replaceProject(demoProject()); notify("Synthetic demo session loaded; not AI-generated."); } });
get("open-project", HTMLInputElement).addEventListener("change", event => {
  void (async () => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    if (file.size > 15_000_000) throw new Error("Project JSON limit is 15 MB.");
    const restored = readProject(JSON.parse(await file.text()));
    if (confirmReplace()) { replaceProject(restored); notify("Project restored, including notes, time signature, tempo, and protected regions."); }
  })().catch(report);
});
async function openMidi(input: HTMLInputElement, target?: TrackId): Promise<void> {
  const file = input.files?.[0]; input.value = ""; if (!file) return;
  if (file.size > 2_000_000) throw new Error("MIDI import limit is 2 MB.");
  const parsed = parseMidi(new Uint8Array(await file.arrayBuffer()), file.name);
  stageMidi(parsed, target);
}
function stageMidi(parsed: ParsedMidi, target?: TrackId): void {
  stop(false); pendingImport = { parsed, ...(target ? { target } : {}) };
  get("import-title", HTMLHeadingElement).textContent = target ? `Replace ${target} MIDI` : `Load ${parsed.name}`;
  get("import-explanation", HTMLParagraphElement).textContent = target
    ? `Choose parts to combine into ${target}. Other lanes and the session's ${formatMeter(project().meter)} time signature and tempo stay unchanged. Note positions in quarter-note units are retained. Project length may extend.`
    : `Map each part to an instrument or Skip. Parts mapped to the same instrument are combined. This replaces the session with the file's ${formatMeter(parsed.meter)} time signature and tempo map.`;
  const table = get("mapping", HTMLTableSectionElement); table.replaceChildren();
  for (const part of parsed.parts) {
    const row = table.insertRow();
    row.insertCell().textContent = `${part.name} / ch ${part.channel + 1} / program ${part.program + 1}`;
    row.insertCell().textContent = String(part.notes.length);
    const select = document.createElement("select"); select.dataset.part = part.id; select.setAttribute("aria-label", `Destination for ${part.id}`);
    for (const definition of target ? TRACKS.filter(track => track.id === target) : TRACKS) {
      const option = document.createElement("option"); option.value = definition.id; option.textContent = definition.name; select.append(option);
    }
    const skip = document.createElement("option"); skip.value = "skip"; skip.textContent = "Skip this part"; select.append(skip);
    select.value = target ? part.suggested === target || parsed.parts.length === 1 ? target : "skip" : part.suggested;
    row.insertCell().append(select);
  }
  const warnings = get("import-warnings", HTMLDivElement); warnings.replaceChildren();
  const meterWarning = target && !sameMeter(parsed.meter, project().meter)
    ? [`The source is in ${formatMeter(parsed.meter)}. Notes keep their tick positions but will fall into bars of the current ${formatMeter(project().meter)} session.`] : [];
  const pedalNotice = parsed.pedal.length
    ? [`${parsed.pedal.length} sustain-pedal events found. Workspace retains them on mapped melodic instrument channels, not on Drums or skipped parts.`] : [];
  for (const text of [...meterWarning, ...pedalNotice, ...parsed.warnings]) { const paragraph = document.createElement("p"); paragraph.textContent = text; warnings.append(paragraph); }
  get("import-error", HTMLParagraphElement).hidden = true;
  get("import-dialog", HTMLDialogElement).showModal();
}
function renderSampleInfo(): void {
  const id = sampleId(get("sample-set", HTMLSelectElement).value), definition = SAMPLES.find(sample => sample.id === id)!;
  get("sample-description", HTMLParagraphElement).textContent = `${definition.key}. ${definition.feel}. ${definition.chords}. All five files share ${definition.bpm} BPM and ${definition.bars} bars.${definition.bars === 32 ? " Sections: opening 1-8 / main 9-16 / breakdown 17-24 / finale 25-32." : ""} Single-track import uses the current session tempo.`;
  get("sample-download", HTMLAnchorElement).href = samplePath(id);
}
async function loadSample(onlyTrack: boolean): Promise<void> {
  const id = sampleId(get("sample-set", HTMLSelectElement).value), target = onlyTrack ? selectedTrack : undefined;
  const response = await fetch(samplePath(id, target ?? "project"));
  if (!response.ok) throw new Error(`Sample file is unavailable (HTTP ${response.status}). Run node scripts\\create-samples.ts in the editor folder.`);
  stageMidi(parseMidi(new Uint8Array(await response.arrayBuffer()), `${id}-${target ?? "project"}.mid`), target);
}
get("sample-set", HTMLSelectElement).addEventListener("change", renderSampleInfo);
get("sample-project", HTMLButtonElement).addEventListener("click", () => { void loadSample(false).catch(report); });
get("sample-track", HTMLButtonElement).addEventListener("click", () => { void loadSample(true).catch(report); });
get("import-project", HTMLInputElement).addEventListener("change", event => { if (event.target instanceof HTMLInputElement) void openMidi(event.target).catch(report); });
get("import-track", HTMLInputElement).addEventListener("change", event => { if (event.target instanceof HTMLInputElement) void openMidi(event.target, selectedTrack).catch(report); });
button("cancel-import", () => { pendingImport = undefined; get("import-dialog", HTMLDialogElement).close(); });
get("import-form", HTMLFormElement).addEventListener("submit", event => {
  event.preventDefault();
  try {
    if (!pendingImport) throw new Error("No MIDI import is pending.");
    const assignments: Record<string, TrackId | "skip"> = {};
    for (const select of get("mapping", HTMLTableSectionElement).querySelectorAll<HTMLSelectElement>("select")) {
      assignments[select.dataset.part!] = select.value === "skip" ? "skip" : trackId(select.value);
    }
    const { parsed, target } = pendingImport;
    const next = applyImport(parsed, assignments, target ? project() : undefined, target);
    if (target) {
      const changed = structuredClone(next);
      commit(draft => Object.assign(draft, changed), `Imported into ${target}. Other lanes, time signature, and tempo preserved.`);
    } else { if (!confirmReplace()) return; replaceProject(next); notify(`MIDI imported in ${formatMeter(next.meter)}.`); }
    const omitted = parsed.parts.filter(part => assignments[part.id] === "skip").reduce((sum, part) => sum + part.notes.length, 0);
    if (omitted) get("status", HTMLParagraphElement).textContent += ` ${omitted} notes explicitly skipped by your mapping.`;
    if (parsed.warnings.length) get("status", HTMLParagraphElement).textContent += ` Import notes: ${parsed.warnings.join(" ")}`;
    pendingImport = undefined; get("import-dialog", HTMLDialogElement).close();
  } catch (error) {
    console.error(error);
    const paragraph = get("import-error", HTMLParagraphElement); paragraph.textContent = error instanceof Error ? error.message : "Import failed."; paragraph.hidden = false;
  }
});
document.addEventListener("keydown", event => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement ||
      get("import-dialog", HTMLDialogElement).open) return;
  try {
    if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); deleteSelected(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault(); stop(false); if (event.shiftKey) history.redo(); else history.undo(); selectedNote = undefined; render(); stash();
    }
    if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); get(playing ? "pause" : "play", HTMLButtonElement).click(); }
  } catch (error) { report(error); }
});
window.addEventListener("pagehide", () => player.stop());
let restoreError: unknown;
let restoredBackup = false;
try {
  const stored = localStorage.getItem(STORAGE);
  if (stored) { history = new History(readProject(JSON.parse(stored))); get("loop-end", HTMLInputElement).value = String(project().bars); restoredBackup = true; }
} catch (error) { restoreError = error; }
render();
renderSampleInfo();
if (restoreError) report(new Error("Could not restore the browser backup. It was not overwritten. Use Open project or start a new session explicitly."));
else if (restoredBackup) notify("Restored your local browser session. Save project downloads a portable backup.");
