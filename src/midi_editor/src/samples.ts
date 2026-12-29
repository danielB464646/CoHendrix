import { BAR, PPQ, emptyProject, lane, readProject, type Project, type TrackId } from "./model.ts";
import { SHOWCASES, createShowcase } from "./showcase.ts";

export const SAMPLES = [
  ...SHOWCASES,
  { id: "indie-pulse", name: "Indie Pulse", bpm: 110, key: "A minor", feel: "Straight rock; warm chords and picked guitar", chords: "Am - F - C - G", bars: 8 },
  { id: "house-lift", name: "House Lift", bpm: 124, key: "B minor", feel: "Four-on-the-floor; offbeat chords and bass", chords: "Bm - Em - A - D", bars: 8 },
  { id: "late-night", name: "Late Night", bpm: 86, key: "D minor", feel: "Sparse hip-hop; extended piano voicings", chords: "Dm7 - Bbmaj7 - Fmaj7 - C7", bars: 8 },
  { id: "shuffle-room", name: "Shuffle Room", bpm: 100, key: "A blues", feel: "Swung hats; walking bass and dominant chords", chords: "A7 - D7 - A7 - E7", bars: 8 },
] as const;
export type SampleId = (typeof SAMPLES)[number]["id"];
export function sampleId(value: string): SampleId {
  const found = SAMPLES.find(sample => sample.id === value);
  if (!found) throw new Error("Unknown demo sample set.");
  return found.id;
}
export function samplePath(id: SampleId, instrument: TrackId | "project" = "project"): string {
  return `/samples/${id}/${instrument}.mid`;
}
export function createSample(id: SampleId): Project {
  const showcase = SHOWCASES.find(item => item.id === id);
  if (showcase) return createShowcase(showcase.id);
  const definition = SAMPLES.find(sample => sample.id === id);
  if (!definition) throw new Error("Unknown demo sample set.");
  const project = emptyProject(`${definition.name} / original demo`, 8);
  project.tempos = [{ tick: 0, us: Math.round(60000000 / definition.bpm) }];
  const roots = id === "indie-pulse" ? [45, 41, 48, 43] : id === "house-lift" ? [47, 40, 45, 50]
    : id === "late-night" ? [50, 46, 53, 48] : [45, 50, 45, 52];
  const intervals = id === "indie-pulse" ? [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]]
    : id === "house-lift" ? [[0, 3, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7]]
      : id === "late-night" ? [[0, 3, 7, 10], [0, 4, 7, 11], [0, 4, 7, 11], [0, 4, 7, 10]]
        : [[0, 4, 7, 10], [0, 4, 7, 10], [0, 4, 7, 10], [0, 4, 7, 10]];
  let serial = 0;
  const add = (track: TrackId, pitch: number, tick: number, duration: number, velocity: number) => {
    lane(project, track).notes.push({
      id: `${id}-${++serial}`, pitch, tick,
      duration: Math.min(duration, project.bars * BAR - tick), velocity,
    });
  };
  for (let bar = 0; bar < 8; bar++) {
    const root = roots[bar % 4]!, chord = intervals[bar % 4]!, at = (beat: number) => bar * BAR + Math.round(beat * PPQ);
    if (id === "indie-pulse") {
      for (const [i, beat] of [0, 1.5, 2, 3.5].entries()) add("bass", root - 12 + (i === 3 ? 7 : 0), at(beat), i % 2 ? 180 : 420, 91 - i * 4);
      for (const interval of chord) {
        add("piano", root + interval + 12, at(0), 780, 70);
        add("piano", root + interval + 12, at(2.5), 620, 62);
      }
      for (let step = 0; step < 8; step++) add("guitar", root + chord[step % chord.length]!, at(step / 2), 190, step % 2 ? 62 : 83);
      for (const beat of [0, 1.5, 2.5]) add("drums", 36, at(beat), 60, 102);
    } else if (id === "house-lift") {
      for (let beat = 0; beat < 4; beat++) {
        add("bass", root - 12 + (beat === 3 ? 12 : 0), at(beat + 0.5), 150, 94);
        for (const interval of chord) add("piano", root + interval + 12, at(beat + 0.5), 145, 75 + beat);
        add("guitar", root + (beat % 2 ? 12 : 7), at(beat + 0.25), 90, 59);
        add("drums", 36, at(beat), 60, 108);
        add("drums", 46, at(beat + 0.5), 60, 75);
      }
    } else if (id === "late-night") {
      add("bass", root - 12, at(0), 740, 92);
      add("bass", root - 5, at(2.75), 280, 73);
      for (const interval of chord) add("piano", root + interval + 12, at(0.25), 1500, 56 + interval % 9);
      for (const [i, beat] of [0.75, 2.25, 3.5].entries()) add("guitar", root + chord[(bar + i) % chord.length]!, at(beat), 150, 58 + i * 5);
      for (const beat of [0, 2.75]) add("drums", 36, at(beat), 60, 94);
      add("drums", 38, at(3.75), 45, 36);
    } else {
      for (let beat = 0; beat < 4; beat++) {
        add("bass", root - 12 + [0, 4, 7, 9][beat]!, at(beat), 390, 88 - beat * 3);
        for (const interval of chord.slice(1)) add("piano", root + interval + 12, at(beat + 2 / 3), 110, 63 + beat * 3);
      }
      for (const [i, beat] of [0, 2 / 3, 2, 2 + 2 / 3].entries()) add("guitar", root + [7, 9, 7, 12][i]!, at(beat), 210, 78);
      for (const beat of [0, 2, 3 + 2 / 3]) add("drums", 36, at(beat), 60, 99);
    }
    for (const beat of [1, 3]) add("drums", 38, at(beat), 60, id === "late-night" ? 82 : 100);
    const hatCount = id === "late-night" ? 4 : 8;
    for (let step = 0; step < hatCount; step++) {
      const beat = id === "late-night" ? step : Math.floor(step / 2) + (step % 2 ? id === "shuffle-room" ? 2 / 3 : 0.5 : 0);
      add("drums", 42, at(beat), 45, step % 2 ? 53 : 76);
    }
    if (bar === 0 || bar === 4) add("drums", 49, at(0), 90, 82);
    if (bar === 7) for (const [index, pitch] of [38, 50, 47, 43].entries()) {
      const tick = at(3 + index / 4);
      const track = lane(project, "drums");
      track.notes = track.notes.filter(note => !(note.tick === tick && note.pitch === pitch));
      add("drums", pitch, tick, 45, 72 + index * 6);
    }
  }
  return readProject(project);
}
