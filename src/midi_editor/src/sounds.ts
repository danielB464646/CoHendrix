import { noteName, type Note, type TrackId } from "./model.ts";

const instrumentRevision = "622c2f1c32c8cfce4158ddc3eb26e518ddef37e5";
const drumRevision = "85fbecf1bec32553395625ea659e2a56dfd7c0e1";
export const SOUND_ASSETS = [
  ...([["piano", "piano", [36, 43, 48, 55, 60, 67, 72, 79, 84]],
    ["bass", "bass-electric", [28, 34, 40, 46, 52]],
    ["guitar", "guitar-acoustic", [40, 45, 50, 55, 59, 64, 69, 74]]] as const)
    .flatMap(([instrument, directory, pitches]) => pitches.map(pitch => ({
      instrument, pitch, path: `/sounds/${instrument}-${pitch}.mp3`,
      url: `https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/${instrumentRevision}/samples/${directory}/${noteName(pitch).replace("#", "s")}.mp3`,
      license: "CC BY 3.0", credit: "Nicholaus P. Brosowsky / tonejs-instruments",
    }))),
  ...([[36, "bd8/BD5050.WAV"], [38, "sd8/SD5050.WAV"], [42, "ch8/CH.WAV"], [46, "oh8/OH50.WAV"],
    [49, "cy8/CY5050.WAV"], [50, "ht8/HT50.WAV"], [47, "mt8/MT50.WAV"], [43, "lt8/LT50.WAV"],
    [37, "rs8/RS.WAV"], [39, "cp8/CP.WAV"], [56, "cb8/CB.WAV"]] as const).map(([pitch, source]) => ({
      instrument: "drums" as const, pitch, path: `/sounds/drums-${pitch}.wav`,
      url: `https://raw.githubusercontent.com/tidalcycles/sounds-tr808-fischer/${drumRevision}/${source}`,
      license: "CC0 1.0", credit: "Michael Fischer / Technopolis TR-808 sample set, distributed by tidalcycles",
    })),
];
type Loaded = { instrument: TrackId; pitch: number; buffer: AudioBuffer; scale: number };
const banks = new WeakMap<BaseAudioContext, Promise<Loaded[]>>();
export async function loadSounds(context: BaseAudioContext): Promise<Loaded[]> {
  const cached = banks.get(context);
  if (cached) return cached;
  const pending = (async () => {
    const result: Loaded[] = [];
    for (let offset = 0; offset < SOUND_ASSETS.length; offset += 5) {
      const batch = await Promise.all(SOUND_ASSETS.slice(offset, offset + 5).map(async asset => {
        const response = await fetch(asset.path, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(`Local sound ${asset.path} is unavailable (HTTP ${response.status}). Restore the bundled assets or explicitly choose Basic synth.`);
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        let peak = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          for (const value of buffer.getChannelData(channel)) peak = Math.max(peak, Math.abs(value));
        }
        if (!Number.isFinite(peak) || peak < 0.0001) throw new Error(`Invalid/silent local sound: ${asset.path}`);
        return { instrument: asset.instrument, pitch: asset.pitch, buffer, scale: Math.min(4, 0.85 / peak) };
      }));
      result.push(...batch);
    }
    return result;
  })();
  banks.set(context, pending);
  try { return await pending; }
  catch (error) { banks.delete(context); throw error; }
}
const drumMap: Record<number, number> = {
  35: 36, 40: 38, 41: 43, 44: 42, 45: 47, 48: 50, 51: 49, 52: 49, 53: 56, 54: 42, 55: 49, 57: 49, 58: 43, 59: 49,
};
export function sampleVoice(context: BaseAudioContext, output: AudioNode, sounds: Loaded[], instrument: TrackId,
  note: Note, at: number, duration: number, ended: () => void): AudioBufferSourceNode {
  const pitch = instrument === "drums" ? drumMap[note.pitch] ?? note.pitch : note.pitch;
  const candidates = sounds.filter(sound => sound.instrument === instrument);
  const sample = candidates.reduce<Loaded | undefined>((best, sound) =>
    !best || Math.abs(sound.pitch - pitch) < Math.abs(best.pitch - pitch) ? sound : best, undefined);
  if (!sample) throw new Error(`No sampled sound loaded for ${instrument}.`);
  const rate = instrument === "drums" ? 1 : 2 ** ((pitch - sample.pitch) / 12);
  const source = context.createBufferSource(), gain = context.createGain();
  source.buffer = sample.buffer; source.playbackRate.value = rate;
  const level = sample.scale * (note.velocity / 127) ** 1.2 * (instrument === "piano" ? 0.38 : instrument === "drums" ? 0.53 : 0.46);
  const naturalEnd = sample.buffer.duration / rate;
  const gate = instrument === "drums" ? naturalEnd : Math.min(duration, naturalEnd);
  const release = instrument === "piano" ? 0.24 : instrument === "guitar" ? 0.1 : 0.07;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + Math.min(0.004, gate / 4));
  if (instrument !== "drums") {
    gain.gain.setValueAtTime(level, at + gate);
    gain.gain.linearRampToValueAtTime(0, at + gate + release);
  }
  source.connect(gain); gain.connect(output);
  source.onended = () => { source.disconnect(); gain.disconnect(); ended(); };
  source.start(at);
  if (instrument !== "drums") source.stop(at + gate + release + 0.01);
  return source;
}
