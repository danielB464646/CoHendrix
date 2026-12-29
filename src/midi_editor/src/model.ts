export const PPQ = 480;
export const BAR = PPQ * 4;
export const MAX_BARS = 4096;
export const MAX_MIDI_TICK = 0x0fffffff;
export const TRACKS = [
  { id: "bass", name: "Bass", color: "#77d5b3", channel: 0, program: 33, low: 28, high: 52 },
  { id: "piano", name: "Piano", color: "#9db4f4", channel: 1, program: 0, low: 48, high: 72 },
  { id: "guitar", name: "Guitar", color: "#e9bc83", channel: 2, program: 24, low: 43, high: 67 },
  { id: "drums", name: "Drums", color: "#df9fb9", channel: 9, program: 0, low: 35, high: 59 },
] as const;
export type TrackId = (typeof TRACKS)[number]["id"];
export interface Note { id: string; pitch: number; tick: number; duration: number; velocity: number; pedalChannel?: number }
export interface PedalEvent { channel: number; tick: number; value: number }
export interface Range { start: number; end: number }
export interface Tempo { tick: number; us: number }
export interface Meter { numerator: number; denominator: number }
export const DEFAULT_METER: Readonly<Meter> = Object.freeze({ numerator: 4, denominator: 4 });
export const ticksPerBeat = (meter: Meter) => BAR / meter.denominator;
export const ticksPerBar = (meter: Meter) => ticksPerBeat(meter) * meter.numerator;
export const projectEnd = (project: Pick<Project, "bars" | "meter">) => project.bars * ticksPerBar(project.meter);
export const sameMeter = (a: Meter, b: Meter) => a.numerator === b.numerator && a.denominator === b.denominator;
export const formatMeter = (meter: Meter) => `${meter.numerator}/${meter.denominator}`;
export interface Track { id: TrackId; notes: Note[]; mute: boolean; solo: boolean; locks: Range[]; pedal: PedalEvent[] }
export interface Project {
  version: 1;
  name: string;
  bars: number;
  meter: Meter;
  tempos: Tempo[];
  tracks: Track[];
}
export const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
function integer(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${label} must be an integer from ${min} to ${max}.`);
  }
  return value;
}
export function readMeter(value: unknown): Meter {
  if (!record(value)) throw new Error("Invalid time signature.");
  const numerator = integer(value.numerator, 1, 255, "Time signature numerator");
  const denominator = integer(value.denominator, 1, 128, "Time signature denominator");
  if (denominator & (denominator - 1)) throw new Error("Time signature denominator must be a power of two.");
  return { numerator, denominator };
}
export function trackId(value: unknown): TrackId {
  if (!TRACKS.some(track => track.id === value)) throw new Error("Unknown instrument track.");
  return value as TrackId;
}
export function readProject(value: unknown): Project {
  if (!record(value) || value.version !== 1 || typeof value.name !== "string" ||
      !value.name.trim() || value.name.length > 120 || !Array.isArray(value.tracks) || value.tracks.length !== 4 ||
      !Array.isArray(value.tempos) || !value.tempos.length || value.tempos.length > 4096) {
    throw new Error("Invalid MIDI workspace project. Expected version 1, a name, four tracks, and a tempo map.");
  }
  const bars = integer(value.bars, 1, MAX_BARS, "Project bars");
  const meter = readMeter(value.meter === undefined ? DEFAULT_METER : value.meter);
  const endTick = projectEnd({ bars, meter });
  if (endTick > MAX_MIDI_TICK) throw new Error("Project length exceeds the MIDI tick limit for this time signature.");
  let previous = -1;
  const tempos: Tempo[] = value.tempos.map((item: unknown) => {
    if (!record(item)) throw new Error("Invalid tempo event.");
    const tick = integer(item.tick, 0, endTick, "Tempo tick");
    const us = integer(item.us, 1, 0xffffff, "Microseconds per quarter note");
    if (tick <= previous) throw new Error("Tempo events must be ordered with unique ticks.");
    previous = tick;
    return { tick, us };
  });
  if (tempos[0]!.tick !== 0) throw new Error("Tempo map must start at tick 0.");
  const ids = new Set<string>(), lanes = new Set<TrackId>();
  const tracks: Track[] = value.tracks.map((item: unknown) => {
    if (!record(item) || !Array.isArray(item.notes) || !Array.isArray(item.locks) ||
        item.locks.length > MAX_BARS || typeof item.mute !== "boolean" || typeof item.solo !== "boolean") {
      throw new Error("Invalid track: expected notes, locks, mute and solo.");
    }
    const id = trackId(item.id);
    if (lanes.has(id)) throw new Error("Project contains duplicate instrument tracks.");
    lanes.add(id);
    const sourcePedal = item.pedal === undefined ? [] : item.pedal;
    if (!Array.isArray(sourcePedal) || sourcePedal.length > 250000 || (id === "drums" && sourcePedal.length)) {
      throw new Error("Invalid sustain events: only melodic tracks can have sustain pedal.");
    }
    const pedal = sourcePedal.map((event: unknown): PedalEvent => {
      if (!record(event)) throw new Error("Invalid sustain pedal event.");
      return { channel: integer(event.channel, 0, 15, "Sustain channel"),
        tick: integer(event.tick, 0, endTick, "Sustain tick"), value: integer(event.value, 0, 127, "Sustain value") };
    }).sort((a, b) => a.tick - b.tick);
    const pedalChannels = new Set(pedal.map(event => event.channel));
    const notes = item.notes.map((note: unknown): Note => {
      if (!record(note) || typeof note.id !== "string" || !note.id || note.id.length > 150 || ids.has(note.id)) {
        throw new Error("Notes must have unique nonempty IDs.");
      }
      ids.add(note.id);
      if (ids.size > 50000) throw new Error("This demo supports at most 50,000 notes per project.");
      const tick = integer(note.tick, 0, endTick - 1, "Note onset");
      const duration = integer(note.duration, 1, endTick, "Note duration");
      if (tick + duration > endTick) throw new Error("A note extends beyond the project. Extend the length before moving it.");
      const pedalChannel = note.pedalChannel === undefined ? undefined : integer(note.pedalChannel, 0, 15, "Note sustain channel");
      if (pedalChannel !== undefined && !pedalChannels.has(pedalChannel)) throw new Error("Note sustain channel has no pedal events.");
      return { id: note.id, pitch: integer(note.pitch, 0, 127, "MIDI pitch"), tick, duration,
        velocity: integer(note.velocity, 1, 127, "Velocity"), ...(pedalChannel === undefined ? {} : { pedalChannel }) };
    }).sort((a: Note, b: Note) => a.tick - b.tick || a.pitch - b.pitch || a.id.localeCompare(b.id));
    const locks = item.locks.map((range: unknown) => {
      if (!record(range)) throw new Error("Invalid protected region.");
      const start = integer(range.start, 0, endTick - 1, "Protected start");
      const end = integer(range.end, start + 1, endTick, "Protected end");
      return { start, end };
    });
    return { id, notes, locks, pedal, mute: item.mute, solo: item.solo };
  });
  return { version: 1, name: value.name.trim(), bars, meter, tempos,
    tracks: TRACKS.map(definition => tracks.find(track => track.id === definition.id)!) };
}
export function emptyProject(name = "Untitled session", bars = 8, meter: Meter = DEFAULT_METER): Project {
  return readProject({ version: 1, name, bars, meter, tempos: [{ tick: 0, us: 500000 }],
    tracks: TRACKS.map(track => ({ id: track.id, notes: [], mute: false, solo: false, locks: [] })) });
}
export const lane = (project: Project, id: TrackId): Track => project.tracks.find(track => track.id === id)!;
export const intersects = (note: Note, range: Range) => note.tick < range.end && note.tick + note.duration > range.start;
export function verifyProtection(before: Project, after: Project): void {
  for (const track of before.tracks) {
    if (!track.locks.length) continue;
    if (before.bars !== after.bars || !sameMeter(before.meter, after.meter) || JSON.stringify(before.tempos) !== JSON.stringify(after.tempos)) {
      throw new Error("Unlock protected regions before changing project length, time signature, or tempo.");
    }
    if (JSON.stringify(track.pedal) !== JSON.stringify(lane(after, track.id).pedal)) {
      throw new Error(`${track.id}: unlock protected regions before replacing sustain events.`);
    }
    const original = track.notes.filter(note => track.locks.some(range => intersects(note, range)));
    const changed = lane(after, track.id).notes.filter(note => track.locks.some(range => intersects(note, range)));
    if (JSON.stringify(original) !== JSON.stringify(changed)) throw new Error(`${track.id}: protected notes cannot be added, moved, resized, changed, or deleted.`);
  }
}
export class History {
  project: Project;
  private past: Project[] = [];
  private future: Project[] = [];
  constructor(project: Project) { this.project = readProject(project); }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  commit(change: (draft: Project) => void): void {
    const draft = structuredClone(this.project);
    change(draft);
    const next = readProject(draft);
    verifyProtection(this.project, next);
    if (JSON.stringify(next) === JSON.stringify(this.project)) return;
    this.past.push(this.project);
    if (this.past.length > 40) this.past.shift();
    this.project = next; this.future = [];
  }
  undo(): void { const project = this.past.pop(); if (project) { this.future.push(this.project); this.project = project; } }
  redo(): void { const project = this.future.pop(); if (project) { this.past.push(this.project); this.project = project; } }
}
export function timing(project: Pick<Project, "tempos" | "bars" | "meter">) {
  const segments: { tick: number; second: number; rate: number }[] = [];
  for (const tempo of project.tempos) {
    const previous = segments.at(-1);
    segments.push({ tick: tempo.tick,
      second: previous ? previous.second + (tempo.tick - previous.tick) * previous.rate : 0,
      rate: tempo.us / 1e6 / PPQ });
  }
  function segment(value: number, key: "tick" | "second") {
    let low = 0, high = segments.length - 1;
    while (low < high) { const mid = Math.ceil((low + high) / 2); if (segments[mid]![key] <= value) low = mid; else high = mid - 1; }
    return segments[low]!;
  }
  const secondsAt = (tick: number) => { const s = segment(tick, "tick"); return s.second + (tick - s.tick) * s.rate; };
  const tickAt = (second: number) => { const s = segment(second, "second"); return s.tick + (second - s.second) / s.rate; };
  return { secondsAt, tickAt, duration: secondsAt(projectEnd(project)) };
}
export function noteName(pitch: number): string {
  return `${["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][pitch % 12]}${Math.floor(pitch / 12) - 1}`;
}
export const DRUM_NAMES: Record<number, string> = {
  35: "Acoustic kick", 36: "Kick", 37: "Side stick", 38: "Snare", 39: "Clap", 40: "Electric snare",
  41: "Low floor tom", 42: "Closed hat", 43: "Floor tom", 44: "Pedal hat", 45: "Low tom", 46: "Open hat",
  47: "Mid tom", 48: "High-mid tom", 49: "Crash", 50: "High tom", 51: "Ride", 52: "China", 53: "Ride bell",
  54: "Tambourine", 55: "Splash", 56: "Cowbell", 57: "Crash 2", 58: "Vibraslap", 59: "Ride 2",
};
export function demoProject(): Project {
  const project = emptyProject("Four instruments / demo", 8);
  project.tempos = [{ tick: 0, us: 545455 }];
  const chords = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]];
  let id = 0;
  const add = (track: TrackId, pitch: number, tick: number, duration: number, velocity: number) =>
    lane(project, track).notes.push({ id: `demo-${++id}`, pitch, tick, duration, velocity });
  for (let bar = 0; bar < 8; bar++) {
    const chord = chords[bar % 4]!;
    for (const beat of [0, 2]) add("bass", chord[0]! - 12, bar * BAR + beat * PPQ, 400, 92);
    for (const pitch of chord) { add("piano", pitch + 12, bar * BAR, 1650, 68); }
    for (let step = 0; step < 8; step++) {
      add("guitar", chord[step % 3]!, bar * BAR + step * 240, 190, step % 2 ? 62 : 79);
      add("drums", 42, bar * BAR + step * 240, 60, step % 2 ? 55 : 82);
    }
    for (const beat of [0, 2]) add("drums", 36, bar * BAR + beat * PPQ, 90, 100);
    for (const beat of [1, 3]) add("drums", 38, bar * BAR + beat * PPQ, 90, 94);
    if (bar === 0 || bar === 4) add("drums", 49, bar * BAR, 120, 80);
  }
  return readProject(project);
}
