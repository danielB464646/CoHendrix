import { TRACKS, projectEnd, readProject, timing, type Note, type Project, type Track, type TrackId } from "./model.ts";
import { loadSounds, sampleVoice } from "./sounds.ts";

export function synthesizeDrum(context: BaseAudioContext, pitch: number): AudioBuffer {
  const hat = [42, 44, 46, 54].includes(pitch), cymbal = [49, 51, 52, 53, 55, 57, 59].includes(pitch);
  const kick = pitch === 35 || pitch === 36;
  const snare = [37, 38, 39, 40].includes(pitch);
  const length = cymbal ? 1.4 : pitch === 46 ? 0.65 : hat ? 0.12 : 0.35;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = pitch * 773, previous = 0;
  for (let i = 0; i < data.length; i++) {
    const time = i / context.sampleRate;
    seed = (1664525 * seed + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1, high = (noise - previous) / 2; previous = noise;
    const fade = Math.min(1, i / 60) * Math.min(1, (data.length - i) / 150);
    const tone = kick ? Math.sin(2 * Math.PI * (48 * time + 2.5 * (1 - Math.exp(-time * 35)))) * Math.exp(-time * 15)
      : snare ? (noise * 0.7 + 0.25 * Math.sin(2 * Math.PI * 185 * time)) * Math.exp(-time * 22)
        : hat || cymbal ? (high * 0.8 + Math.sin(2 * Math.PI * 5200 * time) * 0.1) * Math.exp(-time * (cymbal ? 4 : pitch === 46 ? 8 : 45))
          : Math.sin(2 * Math.PI * (75 + (pitch % 12) * 13) * time) * Math.exp(-time * 14);
    data[i] = tone * fade * 0.8;
  }
  return buffer;
}
export function melodicVoice(context: BaseAudioContext, output: AudioNode, instrument: Exclude<TrackId, "drums">,
  note: Note, at: number, duration: number): { stop: (at?: number) => void } {
  const frequency = 440 * 2 ** ((note.pitch - 69) / 12);
  const gain = context.createGain();
  const level = note.velocity / 127 * (instrument === "piano" ? 0.2 : 0.16);
  const release = instrument === "piano" ? 0.18 : instrument === "guitar" ? 0.09 : 0.05;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + Math.min(0.008, duration / 3));
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, level * (instrument === "bass" ? 0.75 : 0.18)), at + duration);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration + release);
  const filter = context.createBiquadFilter(); filter.type = "lowpass";
  filter.frequency.value = Math.min(12000, frequency * (instrument === "bass" ? 5 : instrument === "guitar" ? 9 : 15));
  gain.connect(filter); filter.connect(output);
  const voices: OscillatorNode[] = [];
  const partials: GainNode[] = [];
  for (let harmonic = 1; harmonic <= (instrument === "piano" ? 3 : 1); harmonic++) {
    const oscillator = context.createOscillator(), partial = context.createGain();
    oscillator.type = instrument === "bass" ? "triangle" : instrument === "guitar" ? "sawtooth" : "sine";
    oscillator.frequency.value = frequency * harmonic;
    partial.gain.value = 1 / (harmonic * harmonic);
    oscillator.connect(partial); partial.connect(gain); voices.push(oscillator); partials.push(partial);
    oscillator.start(at); oscillator.stop(at + duration + release + 0.01);
  }
  let remaining = voices.length;
  for (const voice of voices) voice.onended = () => {
    voice.disconnect(); remaining--;
    if (!remaining) { for (const partial of partials) partial.disconnect(); gain.disconnect(); filter.disconnect(); }
  };
  return { stop: (time = context.currentTime) => { for (const voice of voices) voice.stop(time); } };
}

function lowerBound<T>(items: T[], tick: number, at: (item: T) => number): number {
  let left = 0, right = items.length;
  while (left < right) {
    const middle = (left + right) >>> 1;
    if (at(items[middle]!) < tick) left = middle + 1;
    else right = middle;
  }
  return left;
}

export function releaseWithSustain(track: Track, end: number): (note: Note) => number {
  const keyUp = (note: Note) => note.tick + note.duration;
  if (!track.pedal.length || track.id === "drums") return keyUp;
  type Span = { down: number; up: number };
  const spans = new Map<number, Span[]>(), pressed = new Map<number, Span>();
  for (const event of track.pedal) {
    const current = pressed.get(event.channel);
    if (event.value >= 64 && !current) {
      const span = { down: event.tick, up: end };
      const channel = spans.get(event.channel) ?? [];
      if (!spans.has(event.channel)) spans.set(event.channel, channel);
      channel.push(span);
      pressed.set(event.channel, span);
    } else if (event.value < 64 && current) {
      current.up = event.tick;
      pressed.delete(event.channel);
    }
  }
  const onsets = new Map<number, number[]>();
  const key = (note: Note) => (note.pedalChannel ?? -1) * 128 + note.pitch;
  for (const note of track.notes) {
    if (note.pedalChannel === undefined) continue;
    const starts = onsets.get(key(note)) ?? [];
    if (!onsets.has(key(note))) onsets.set(key(note), starts);
    starts.push(note.tick);
  }
  return note => {
    const normal = keyUp(note);
    const channel = note.pedalChannel === undefined ? undefined : spans.get(note.pedalChannel);
    if (!channel) return normal;
    const span = channel[lowerBound(channel, normal, span => span.up)];
    // Match CoHendrix: a simultaneous lift releases the note; a simultaneous press does not catch it.
    if (!span || span.down >= normal || span.up <= normal) return normal;
    const starts = onsets.get(key(note));
    const retrigger = starts?.[lowerBound(starts, normal, tick => tick)];
    return Math.min(span.up, retrigger ?? Infinity);
  };
}

export class Player {
  constructor(privateMode: "sampled" | "synth" = "synth") { this.mode = privateMode; }
  private mode: "sampled" | "synth";
  private sampled?: Awaited<ReturnType<typeof loadSounds>>;
  private room?: ConvolverNode;
  private roomLevel?: GainNode;
  setSoundMode(mode: "sampled" | "synth"): void {
    this.stop(); this.mode = mode;
    if (this.roomLevel) this.roomLevel.gain.value = mode === "sampled" ? 0.11 : 0;
  }
  private context?: AudioContext;
  private output?: DynamicsCompressorNode;
  private buffers = new Map<number, AudioBuffer>();
  private voices = new Set<{ stop: (at?: number) => void }>();
  private timer?: ReturnType<typeof setInterval>;
  private frame = 0;
  private generation = 0;
  private trackOutputs = new Map<TrackId, GainNode>();
  setMix(project: Pick<Project, "tracks">, immediate = false): void {
    if (!this.context) return;
    const soloed = project.tracks.some(track => track.solo);
    for (const track of project.tracks) {
      const gain = this.trackOutputs.get(track.id)!.gain;
      const value = !track.mute && (!soloed || track.solo) ? 1 : 0;
      const now = this.context.currentTime;
      gain.cancelAndHoldAtTime(now);
      if (immediate) gain.setValueAtTime(value, now);
      else gain.linearRampToValueAtTime(value, now + 0.015);
    }
  }
  async play(input: Project, start: number, end: number, loop: boolean,
    position: (tick: number) => void, finished: () => void, loopStart = start): Promise<void> {
    this.stop();
    const project = readProject(input), generation = this.generation, clock = timing(project);
    if (start < 0 || start >= end || end > projectEnd(project) || loopStart < 0 || loopStart > start) throw new Error("Playback range must be inside the project.");
    if (!this.context) {
      this.context = new AudioContext();
      this.output = this.context.createDynamicsCompressor();
      this.output.threshold.value = -12; this.output.ratio.value = 12;
      this.output.connect(this.context.destination);
      for (const track of TRACKS) {
        const output = this.context.createGain();
        output.connect(this.output);
        this.trackOutputs.set(track.id, output);
      }
    }
    const context = this.context;
    this.setMix(project, true);
    await context.resume();
    if (generation !== this.generation) return;
    if (context.state !== "running") throw new Error("Audio permission was denied. Click Play again or check browser sound settings.");
    if (this.mode === "sampled") {
      this.sampled = await loadSounds(context);
      if (generation !== this.generation) return;
      if (!this.room) {
        const impulse = context.createBuffer(2, Math.round(context.sampleRate * 0.65), context.sampleRate);
        let seed = 193;
        for (let channel = 0; channel < 2; channel++) {
          const data = impulse.getChannelData(channel);
          for (let i = 0; i < data.length; i++) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            data[i] = (seed / 0x80000000 - 1) * (1 - i / data.length) ** 3;
          }
        }
        this.room = context.createConvolver(); this.room.buffer = impulse;
        const wet = context.createGain(); wet.gain.value = 0.11; this.roomLevel = wet;
        this.room.connect(wet); wet.connect(this.output!);
        for (const id of ["piano", "guitar"] as const) this.trackOutputs.get(id)!.connect(this.room);
      }
    }
    // Keep silent tracks scheduled too, so unmuting reveals sustained notes at the same musical position.
    const events = project.tracks
      .flatMap(track => {
        const release = releaseWithSustain(track, projectEnd(project));
        return track.notes.map(note => ({ track: track.id, note, tick: Math.max(loopStart, note.tick), release: release(note) }))
          .filter(event => event.note.tick < end && event.release > loopStart);
      })
      .sort((a, b) => a.tick - b.tick);
    const firstEvents = events.filter(event => event.release > start)
      .map(event => ({ ...event, tick: Math.max(start, event.tick) }));
    const origin = context.currentTime + 0.07, startSeconds = clock.secondsAt(start);
    const loopSeconds = clock.secondsAt(loopStart), firstLength = clock.secondsAt(end) - startSeconds;
    const length = clock.secondsAt(end) - loopSeconds;
    let cycle = 0, index = 0;
    const hats: { source: AudioBufferSourceNode; end: number }[] = [];
    const schedule = () => {
      if (generation !== this.generation || !events.length) return;
      while (true) {
        const event = (cycle === 0 ? firstEvents : events)[index];
        if (!event) { if (!loop) return; index = 0; cycle++; continue; }
        const at = origin + (cycle === 0 ? clock.secondsAt(event.tick) - startSeconds
          : firstLength + (cycle - 1) * length + clock.secondsAt(event.tick) - loopSeconds);
        if (at > context.currentTime + 0.12) return;
        index++;
        if (at < context.currentTime) continue;
        const duration = Math.max(0.01, clock.secondsAt(Math.min(event.release, end)) - clock.secondsAt(event.tick));
        if (this.mode === "sampled") {
          let voice: AudioBufferSourceNode;
          voice = sampleVoice(context, this.trackOutputs.get(event.track)!, this.sampled!, event.track, event.note, at, duration,
            () => this.voices.delete(voice));
          this.voices.add(voice);
          if (event.track === "drums") {
            if ([42, 44].includes(event.note.pitch)) for (const hat of hats) if (hat.end > at) { hat.source.stop(at); hat.end = at; }
            if (event.note.pitch === 46) hats.push({ source: voice, end: at + 2 });
            for (let i = hats.length - 1; i >= 0; i--) if (hats[i]!.end < context.currentTime) hats.splice(i, 1);
          }
          continue;
        }
        if (event.track === "drums") {
          let buffer = this.buffers.get(event.note.pitch);
          if (!buffer) { buffer = synthesizeDrum(context, event.note.pitch); this.buffers.set(event.note.pitch, buffer); }
          const source = context.createBufferSource(), gain = context.createGain();
          source.buffer = buffer; gain.gain.value = event.note.velocity / 127 * 0.45;
          source.connect(gain); gain.connect(this.trackOutputs.get(event.track)!);
          if ([42, 44].includes(event.note.pitch)) for (const hat of hats) if (hat.end > at) { hat.source.stop(at); hat.end = at; }
          if (event.note.pitch === 46) hats.push({ source, end: at + buffer.duration });
          for (let i = hats.length - 1; i >= 0; i--) if (hats[i]!.end < context.currentTime) hats.splice(i, 1);
          this.voices.add(source);
          source.onended = () => { this.voices.delete(source); source.disconnect(); gain.disconnect(); };
          source.start(at);
        } else {
          const voice = melodicVoice(context, this.trackOutputs.get(event.track)!, event.track, event.note, at, duration);
          this.voices.add(voice);
          setTimeout(() => this.voices.delete(voice), Math.ceil((at - context.currentTime + duration + 0.3) * 1000));
        }
      }
    };
    schedule(); this.timer = setInterval(schedule, 25);
    const update = () => {
      if (generation !== this.generation) return;
      const elapsed = Math.max(0, context.currentTime - origin);
      if (!loop && elapsed >= firstLength) { this.stop(); position(end); finished(); return; }
      position(clock.tickAt(elapsed < firstLength ? startSeconds + elapsed : loopSeconds + (elapsed - firstLength) % length));
      this.frame = requestAnimationFrame(update);
    };
    update();
  }
  stop(): void {
    this.generation++; clearInterval(this.timer); cancelAnimationFrame(this.frame);
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }
}
