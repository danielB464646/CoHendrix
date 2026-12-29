import { PPQ, MAX_BARS, MAX_MIDI_TICK, DEFAULT_METER, TRACKS, emptyProject, lane, projectEnd, readMeter, readProject,
  sameMeter, ticksPerBar, type Meter, type Note, type PedalEvent, type Project, type Tempo, type TrackId } from "./model.ts";

class Reader {
  offset = 0;
  bytes: Uint8Array;
  constructor(bytes: Uint8Array) { this.bytes = bytes; }
  take(n: number) {
    if (!Number.isInteger(n) || n < 0 || this.offset + n > this.bytes.length) throw new Error("Truncated or malformed MIDI file.");
    const bytes = this.bytes.subarray(this.offset, this.offset + n); this.offset += n; return bytes;
  }
  byte() { return this.take(1)[0]!; }
  u16() { return this.byte() * 256 + this.byte(); }
  u32() { return this.u16() * 65536 + this.u16(); }
  text(n: number) { return new TextDecoder().decode(this.take(n)); }
  variable() {
    let result = 0;
    for (let i = 0; i < 4; i++) { const b = this.byte(); result = result * 128 + (b & 127); if (b < 128) return result; }
    throw new Error("MIDI variable-length quantity exceeds four bytes.");
  }
}
export interface MidiPart { id: string; name: string; channel: number; program: number; suggested: TrackId; notes: Note[] }
export interface ParsedMidi { name: string; bars: number; endTick: number; meter: Meter; tempos: Tempo[]; pedal: PedalEvent[]; parts: MidiPart[]; warnings: string[] }
function suggest(name: string, channel: number, program: number): TrackId {
  if (channel === 9 || /drum|percussion/i.test(name)) return "drums";
  if (program >= 32 && program <= 39 || /\bbass\b/i.test(name)) return "bass";
  if (program >= 24 && program <= 31 || /guitar/i.test(name)) return "guitar";
  return "piano";
}
export function parseMidi(bytes: Uint8Array, name: string): ParsedMidi {
  if (bytes.length > 2_000_000) throw new Error("MIDI file limit is 2 MB.");
  const file = new Reader(bytes);
  if (file.text(4) !== "MThd") throw new Error("Not a Standard MIDI File (MThd header missing).");
  const header = new Reader(file.take(file.u32()));
  const format = header.u16(), count = header.u16(), division = header.u16();
  if (format > 1 || count < 1 || count > 128 || (format === 0 && count !== 1)) throw new Error("Use synchronous MIDI format 0 or 1, with at most 128 source tracks.");
  if (!division || division & 0x8000) throw new Error("SMPTE/zero time division is unsupported. Use a PPQ MIDI file.");
  const toTick = (tick: number) => Math.round(tick * PPQ / division);
  const parts: MidiPart[] = [], tempos: Tempo[] = [], warnings: string[] = [];
  const pedal: PedalEvent[] = [];
  const meters = new Map<number, Meter>();
  let end = 0, events = 0, noteId = 0, omitted = 0, dangling = 0, unmatched = 0, overlapping = 0;
  for (let index = 0; index < count; index++) {
    if (file.text(4) !== "MTrk") throw new Error("Expected an MTrk chunk.");
    const track = new Reader(file.take(file.u32()));
    const programs = Array<number>(16).fill(0);
    const active = new Map<string, { part: MidiPart; note: Note }[]>();
    const groups = new Map<string, MidiPart>();
    let tick = 0, running = 0, title = `Source ${index + 1}`, ended = false;
    while (track.offset < track.bytes.length) {
      if (++events > 250000) throw new Error("MIDI exceeds 250,000 events.");
      tick += track.variable();
      if (toTick(tick) > MAX_MIDI_TICK) throw new Error("File exceeds the workspace MIDI tick limit. No file was truncated.");
      const firstByte = track.byte();
      const status = firstByte >= 128 ? firstByte : running;
      if (firstByte < 128) track.offset--;
      if (status < 128) throw new Error("Invalid MIDI running status.");
      if (status === 255) {
        running = 0;
        const type = track.byte(), data = track.take(track.variable());
        if (type === 47) {
          if (data.length || track.offset !== track.bytes.length) throw new Error("Malformed end-of-track marker.");
          ended = true; break;
        }
        if (type === 3) title = new TextDecoder().decode(data).replace(/[\x00-\x1f]/g, "").slice(0, 100) || title;
        if (type === 81) {
          if (data.length !== 3) throw new Error("Invalid MIDI tempo.");
          const us = data[0]! * 65536 + data[1]! * 256 + data[2]!;
          if (!us) throw new Error("MIDI tempo cannot be zero.");
          tempos.push({ tick: toTick(tick), us });
        }
        if (type === 88) {
          if (data.length !== 4) throw new Error("Invalid MIDI time signature event.");
          const meter = readMeter({ numerator: data[0], denominator: 2 ** data[1]! });
          const previous = meters.get(tick);
          if (previous && !sameMeter(previous, meter)) throw new Error("Conflicting MIDI time signatures at the same position.");
          meters.set(tick, meter);
        }
        continue;
      }
      if (status === 240 || status === 247) { running = 0; track.take(track.variable()); omitted++; continue; }
      if (status >= 240) throw new Error("Unsupported MIDI system event.");
      running = status;
      const kind = status >> 4, channel = status & 15, a = track.byte(), b = [12, 13].includes(kind) ? 0 : track.byte();
      if (a > 127 || b > 127) throw new Error("Invalid MIDI data byte.");
      if (kind === 12) { programs[channel] = a; continue; }
      if (kind === 11 && a === 64 && channel !== 9) { pedal.push({ channel, tick: toTick(tick), value: b }); continue; }
      if (kind !== 8 && kind !== 9) { omitted++; continue; }
      const key = `${channel}:${a}`, queue = active.get(key) ?? [];
      if (kind === 9 && b > 0) {
        if (++noteId > 50000) throw new Error("MIDI exceeds the 50,000-note limit.");
        if (queue.length) overlapping++;
        const groupKey = `${channel}:${programs[channel]}`;
        let part = groups.get(groupKey);
        if (!part) {
          part = { id: `${index}-${groupKey}`, name: title, channel, program: programs[channel]!,
            suggested: suggest(title, channel, programs[channel]!), notes: [] };
          groups.set(groupKey, part); parts.push(part);
        }
        const note = { id: `import-${index}-${noteId}`, pitch: a, tick: toTick(tick), duration: 60, velocity: b };
        part.notes.push(note); queue.push({ part, note }); active.set(key, queue);
      } else {
        const entry = queue.shift();
        if (entry) entry.note.duration = Math.max(1, toTick(tick) - entry.note.tick);
        else unmatched++;
      }
    }
    if (!ended) throw new Error("A source track is missing its end-of-track marker.");
    for (const queue of active.values()) dangling += queue.length;
    end = Math.max(end, toTick(tick));
  }
  if (file.offset !== bytes.length) throw new Error("Unexpected data after MIDI tracks.");
  if (!parts.length) throw new Error("No MIDI notes were found.");
  for (const part of parts) for (const note of part.notes) end = Math.max(end, note.tick + note.duration);
  const meter = meters.get(0) ?? DEFAULT_METER;
  for (const signature of meters.values()) {
    if (!sameMeter(meter, signature)) throw new Error("MIDI time signature changes are unsupported. Use a single time signature from the start.");
  }
  const bars = Math.max(1, Math.ceil(end / ticksPerBar(meter)));
  if (bars > MAX_BARS) throw new Error(`Import exceeds ${MAX_BARS} bars.`);
  if (projectEnd({ bars, meter }) > MAX_MIDI_TICK) throw new Error("File exceeds the workspace MIDI tick limit. No file was truncated.");
  const map = new Map<number, number>([[0, 500000]]);
  for (const tempo of tempos.sort((a, b) => a.tick - b.tick)) map.set(tempo.tick, tempo.us);
  if (!tempos.length) warnings.push("No tempo specified: MIDI default 120 BPM used.");
  if (division !== PPQ) warnings.push(`Timing converted from ${division} to ${PPQ} PPQ; original resolution may be rounded.`);
  if (omitted) warnings.push(`${omitted} unsupported controller, pitch-bend, aftertouch, or SysEx events omitted.`);
  if (dangling) warnings.push(`${dangling} unclosed notes assigned a short 60-tick duration.`);
  if (unmatched) warnings.push(`${unmatched} unmatched note-offs ignored.`);
  if (overlapping) warnings.push(`${overlapping} same-pitch overlaps paired with note-offs in FIFO order.`);
  warnings.push("Instrument programs are mapped to the four fixed sounds. Note pitches/velocities are retained. This is not a full-fidelity MIDI workstation.");
  return { name: name.replace(/\.(mid|midi)$/i, "").slice(0, 120), bars, endTick: end, meter,
    tempos: [...map].map(([tick, us]) => ({ tick, us })), pedal: pedal.sort((a, b) => a.tick - b.tick), parts, warnings };
}
export function applyImport(parsed: ParsedMidi, assignments: Record<string, TrackId | "skip">, base?: Project, target?: TrackId): Project {
  for (const part of parsed.parts) {
    const assignment = assignments[part.id];
    if (assignment !== "skip" && !TRACKS.some(track => track.id === assignment)) {
      throw new Error("Every source part needs an explicit destination or Skip selection.");
    }
  }
  const project = target && base ? readProject(base) : emptyProject(parsed.name, parsed.bars, parsed.meter);
  const selected = parsed.parts.filter(part => assignments[part.id] && assignments[part.id] !== "skip");
  if (!selected.length) throw new Error("Assign at least one source part.");
  if (target) {
    if (!base) throw new Error("Per-track import needs an existing project.");
    if (lane(project, target).locks.length) throw new Error("Unlock this track's protected regions before replacing its MIDI.");
    project.bars = Math.max(project.bars, Math.ceil(parsed.endTick / ticksPerBar(project.meter)));
    if (project.bars !== base.bars && base.tracks.some(track => track.locks.length)) throw new Error("Unlock protected regions before extending project length.");
    lane(project, target).notes = [];
    lane(project, target).pedal = [];
  }
  const pedalByChannel = new Map<number, PedalEvent[]>();
  for (const event of parsed.pedal) {
    const events = pedalByChannel.get(event.channel) ?? [];
    if (!pedalByChannel.has(event.channel)) pedalByChannel.set(event.channel, events);
    events.push(event);
  }
  const copied = new Set<string>();
  let serial = 0;
  for (const part of selected) {
    const id = target ?? assignments[part.id];
    if (!id || id === "skip") continue;
    const track = lane(project, id);
    const pedal = id === "drums" ? undefined : pedalByChannel.get(part.channel);
    if (pedal && !copied.has(`${id}:${part.channel}`)) {
      track.pedal = track.pedal.concat(pedal);
      copied.add(`${id}:${part.channel}`);
    }
    track.notes.push(...part.notes.map(note => ({ ...note, id: `midi-${id}-${++serial}`,
      ...(pedal ? { pedalChannel: part.channel } : {}) })));
  }
  if (target) {
    const existing = new Set(base!.tracks.filter(track => track.id !== target).flatMap(track => track.notes.map(note => note.id)));
    for (const note of lane(project, target).notes) { while (existing.has(note.id)) note.id += "-new"; existing.add(note.id); }
  } else project.tempos = parsed.tempos;
  return readProject(project);
}
const u32 = (n: number) => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
function variable(n: number): number[] {
  const bytes = [n & 127]; while ((n = Math.floor(n / 128)) > 0) bytes.unshift(n & 127 | 128); return bytes;
}
function chunk(events: { tick: number; priority: number; data: number[] }[], end: number): number[] {
  events.sort((a, b) => a.tick - b.tick || a.priority - b.priority);
  const bytes: number[] = [];
  let tick = 0;
  for (const event of events) { bytes.push(...variable(event.tick - tick), ...event.data); tick = event.tick; }
  bytes.push(...variable(end - tick), 255, 47, 0);
  return [77, 84, 114, 107, ...u32(bytes.length), ...bytes];
}
export function exportMidi(input: Project, only?: TrackId): Uint8Array {
  const project = readProject(input), end = projectEnd(project);
  const text = (value: string) => { const bytes = [...new TextEncoder().encode(value)]; return [255, 3, ...variable(bytes.length), ...bytes]; };
  const chunks = [chunk([
    { tick: 0, priority: 0, data: text(project.name) },
    { tick: 0, priority: 1, data: [255, 88, 4, project.meter.numerator, Math.log2(project.meter.denominator), 24, 8] },
    ...project.tempos.map(tempo => ({ tick: tempo.tick, priority: 2,
      data: [255, 81, 3, tempo.us >>> 16 & 255, tempo.us >>> 8 & 255, tempo.us & 255] })),
  ], end)];
  const definitions = TRACKS.filter(track => !only || track.id === only);
  const fixedChannels = new Set<number>([9, ...definitions.map(track => track.channel)]);
  const spareChannels = Array.from({ length: 16 }, (_, i) => i).filter(channel => !fixedChannels.has(channel));
  for (const definition of definitions) {
    const track = lane(project, definition.id);
    const groups = new Map<number | undefined, Note[]>();
    for (const note of track.notes) {
      const notes = groups.get(note.pedalChannel) ?? [];
      if (!groups.has(note.pedalChannel)) groups.set(note.pedalChannel, notes);
      notes.push(note);
    }
    for (const event of track.pedal) if (!groups.has(event.channel)) groups.set(event.channel, []);
    if (!groups.size) groups.set(undefined, []);
    let first = true;
    for (const [pedalChannel, notes] of groups) {
      const channel = first ? definition.channel : spareChannels.shift();
      first = false;
      if (channel === undefined) throw new Error("MIDI export has too many independent sustain channels (15 melodic channels maximum).");
      const pedal = pedalChannel === undefined ? [] : track.pedal.filter(event => event.channel === pedalChannel);
      chunks.push(...instrumentChunks(notes, pedal, channel, definition.program, definition.name, end, text));
    }
  }
  if (chunks.length > 128) throw new Error("Too many overlap tracks to export (limit 128).");
  const header = [77, 84, 104, 100, 0, 0, 0, 6, 0, 1, chunks.length >>> 8, chunks.length & 255, PPQ >>> 8, PPQ & 255];
  const output = new Uint8Array(header.length + chunks.reduce((sum, item) => sum + item.length, 0));
  output.set(header); let offset = header.length;
  for (const item of chunks) { output.set(item, offset); offset += item.length; }
  return output;
}

function instrumentChunks(notes: Note[], pedal: PedalEvent[], channel: number, program: number, name: string,
  end: number, text: (value: string) => number[]): number[][] {
  const layers: { notes: Note[]; releases: Map<number, number> }[] = [{ notes: [], releases: new Map() }];
  for (const note of notes) {
    let layer = layers.find(layer => (layer.releases.get(note.pitch) ?? 0) <= note.tick + note.duration);
    if (!layer) { if (layers.length > 120) throw new Error("Too many nested same-pitch overlaps for MIDI export."); layer = { notes: [], releases: new Map() }; layers.push(layer); }
    layer.notes.push(note); layer.releases.set(note.pitch, note.tick + note.duration);
  }
  return layers.map((layer, index) => chunk([
    { tick: 0, priority: 0, data: text(`${name}${index ? ` overlap ${index}` : ""}`) },
    { tick: 0, priority: 1, data: [0xc0 | channel, program] },
    ...(index === 0 ? pedal.map(event => ({ tick: event.tick, priority: 3, data: [0xb0 | channel, 64, event.value] })) : []),
    ...layer.notes.flatMap(note => [
      { tick: note.tick, priority: 4, data: [0x90 | channel, note.pitch, note.velocity] },
      { tick: note.tick + note.duration, priority: 2, data: [0x80 | channel, note.pitch, 0] },
    ]),
  ], end));
}
