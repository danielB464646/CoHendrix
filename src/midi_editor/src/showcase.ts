import { BAR, PPQ, emptyProject, lane, readProject, type Project, type TrackId } from "./model.ts";

export const SHOWCASES = [
  { id: "velvet-circuit", name: "SHOWCASE / Velvet Circuit", bpm: 104, key: "E minor / neo-soul", feel: "Extended voicings, syncopated bass, guitar answers and ghost notes", chords: "Em9 - Am9 - D13 - Gmaj9 - Cmaj9 - F#m7b5 - B7", bars: 32 },
  { id: "horizon-drive", name: "SHOWCASE / Horizon Drive", bpm: 128, key: "D minor / progressive house", feel: "Arpeggiated build, breakdown, rising drums and final drop", chords: "Dm9 - Bbmaj9 - Fmaj9 - Cadd9", bars: 32 },
  { id: "after-the-storm", name: "SHOWCASE / After the Storm", bpm: 96, key: "D minor / cinematic rock", feel: "Quiet opening, driving riffs, half-time bridge and big ending", chords: "Dm - Bb - F - C - Gm - A7", bars: 32 },
  { id: "blue-hour", name: "SHOWCASE / Blue Hour", bpm: 116, key: "C major / jazz lounge", feel: "Swung ride, walking bass, rootless piano comping and guitar melody", chords: "Dm9 - G13 - Cmaj9 - A7b9 - Fmaj9 - Bm7b5 - E7", bars: 32 },
] as const;
export type ShowcaseId = (typeof SHOWCASES)[number]["id"];

export function createShowcase(id: ShowcaseId): Project {
  const definition = SHOWCASES.find(item => item.id === id);
  if (!definition) throw new Error("Unknown showcase arrangement.");
  const project = emptyProject(`${definition.name} / original demo`, definition.bars);
  project.tempos = [{ tick: 0, us: Math.round(60000000 / definition.bpm) }];
  const jazz = id === "blue-hour", soul = id === "velvet-circuit", house = id === "horizon-drive";
  const roots = jazz ? [38, 43, 36, 45, 41, 47, 40, 45] : soul ? [40, 45, 38, 43, 36, 42, 47, 47]
    : house ? [38, 34, 41, 36, 38, 34, 41, 36] : [38, 34, 41, 36, 43, 34, 45, 45];
  const voicings = jazz ? [[0, 3, 7, 10, 14], [0, 4, 10, 14, 21], [0, 4, 7, 11, 14], [0, 4, 7, 10, 13],
    [0, 4, 7, 11, 14], [0, 3, 6, 10], [0, 4, 7, 10, 13], [0, 4, 7, 10]]
    : soul ? [[0, 3, 7, 10, 14], [0, 3, 7, 10, 14], [0, 4, 10, 14, 21], [0, 4, 7, 11, 14],
      [0, 4, 7, 11, 14], [0, 3, 6, 10], [0, 4, 7, 10, 13], [0, 4, 7, 10]]
      : house ? [[0, 3, 7, 10, 14], [0, 4, 7, 11, 14], [0, 4, 7, 11, 14], [0, 4, 7, 14],
        [0, 3, 7, 10, 14], [0, 4, 7, 11, 14], [0, 4, 7, 11, 14], [0, 4, 7, 14]]
        : [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7, 10], [0, 4, 7, 10]];
  let serial = 0;
  const put = (instrument: TrackId, pitch: number, tick: number, duration: number, velocity: number) => {
    tick = Math.max(0, Math.round(tick));
    if (tick >= project.bars * BAR) return;
    lane(project, instrument).notes.push({
      id: `${id}-${++serial}`, pitch, tick,
      duration: Math.max(1, Math.min(Math.round(duration), project.bars * BAR - tick)),
      velocity: Math.max(1, Math.min(127, Math.round(velocity))),
    });
  };
  for (let bar = 0; bar < 32; bar++) {
    const section = Math.floor(bar / 8), part = bar % 8;
    const root = roots[part]!, chord = voicings[part]!;
    const intro = section === 0 && part < 4, breakdown = section === 2;
    const energy = intro ? 0.6 : breakdown ? 0.72 : section === 3 ? 1 : 0.88;
    const at = (beat: number, delay = 0) => bar * BAR + beat * PPQ + delay;
    const hit = (pitch: number, beat: number, velocity: number) => put("drums", pitch, at(beat, jazz || soul ? (bar * 7 + pitch) % 9 : 0), 50, velocity * energy);
    const comp = (beat: number, duration: number, velocity: number) => {
      for (const [index, interval] of chord.slice(jazz || soul ? 1 : 0).entries()) {
        let pitch = root + 12 + interval;
        if (pitch > 78) pitch -= 12;
        put("piano", pitch, at(beat, index * 4 + (soul ? 9 : 0)), duration, (velocity - index * 3) * energy);
      }
    };
    if (jazz) {
      const walk = part % 2 ? [0, 4, 7, 11] : [0, 7, 10, 11];
      for (let beat = 0; beat < 4; beat++) {
        const nextRoot = roots[(part + 1) % 8]!;
        put("bass", beat === 3 ? nextRoot - 1 : root + walk[beat]!, at(beat), 405, (86 - beat * 3) * energy);
      }
      for (const beat of (intro ? [1 + 2 / 3] : part % 2 ? [0, 2 + 2 / 3] : [1 + 2 / 3, 3])) comp(beat, 270, 75);
      const motif = [2, 1, 3, 2, 0, 1];
      if (!breakdown || part >= 4) for (let i = 0; i < (intro ? 2 : 6); i++) {
        put("guitar", root + 24 + chord[motif[(i + part) % motif.length]! % chord.length]!,
          at([0, 2 / 3, 1.5, 2, 2 + 2 / 3, 3.5][i]!), i % 3 === 0 ? 240 : 130, 73 - i * 3);
      }
      for (const beat of [0, 1, 1 + 2 / 3, 2, 3, 3 + 2 / 3]) hit(51, beat, beat % 1 ? 57 : 78);
      for (const beat of [1, 3]) hit(44, beat, 62);
      hit(36, 0, 65); if (!intro) hit(38, 2 + 2 / 3, 48);
    } else if (soul) {
      const rhythm = intro ? [0, 2.5] : breakdown ? [0, 1.75, 3] : [0, 0.75, 1.5, 2.75, 3.5];
      rhythm.forEach((beat, i) => put("bass", root + [0, 7, 10, 12, 7][(i + (part % 2)) % 5]!, at(beat, i % 2 ? 10 : 0), i % 2 ? 125 : 260, (100 - i * 5) * energy));
      for (const beat of (intro ? [0.25] : part % 2 ? [0, 1.75, 3.25] : [0.25, 2.5])) comp(beat, intro ? 1300 : 390, 82);
      for (const [i, beat] of (intro ? [1.5, 3.5] : [0.75, 1.5, 2.75, 3.5]).entries()) {
        const upper = chord[(i + part) % chord.length]!;
        put("guitar", root + 24 + upper % 12, at(beat, 5), 110, (77 - i * 4) * energy);
        if (section === 3) put("guitar", root + 24 + chord[(i + 1) % chord.length]! % 12, at(beat, 14), 95, 55);
      }
      for (const beat of (intro ? [0] : [0, 1.5, 2.75])) hit(36, beat, 110);
      if (!intro) for (const beat of [1, 3]) hit(38, beat, 106);
      if (section !== 0) for (const beat of [0.875, 2.625, 3.75]) hit(38, beat, 34 + part * 2);
      for (let i = 0; i < (breakdown ? 4 : 16); i++) hit(i === 14 && part % 2 ? 46 : 42, i / (breakdown ? 1 : 4), i % 4 === 0 ? 83 : i % 2 ? 40 : 61);
    } else if (house) {
      const bassRhythm = intro ? [0.5, 2.5] : breakdown ? [0] : [0.5, 1.25, 1.75, 2.5, 3.25, 3.75];
      bassRhythm.forEach((beat, i) => put("bass", root + (i % 3 === 2 ? 12 : 0), at(beat), breakdown ? 1500 : 145, (98 - i * 3) * energy));
      if (intro || breakdown) comp(0, 1680, 70);
      else for (const beat of [0.5, 1.5, 2.5, 3.5]) comp(beat, 150, 88);
      const arpeggio = [0, 2, 1, 3, 2, 4, 3, 1];
      const steps = intro ? 4 : breakdown ? 8 : 16;
      for (let i = 0; i < steps; i++) put("guitar", root + 24 + chord[arpeggio[(i + part) % 8]! % chord.length]!,
        at(i * 4 / steps), steps === 4 ? 350 : 85, (67 + (i % 4 === 0 ? 18 : -i % 3 * 5)) * energy);
      if (!breakdown || part >= 6) for (const beat of [0, 1, 2, 3]) hit(36, beat, 116);
      if (!intro && !breakdown) for (const beat of [1, 3]) { hit(38, beat, 94); hit(39, beat, 69); }
      if (!intro && !breakdown) for (let i = 0; i < 8; i++) hit(i % 2 ? 46 : 42, i / 2, i % 2 ? 65 : 43);
      if (breakdown && part >= 4) {
        const steps = part === 7 ? 16 : 8;
        for (let i = 0; i < steps; i++) hit(38, i * 4 / steps, 40 + part * 5 + i);
      }
    } else {
      const riff = [0, 0, 7, 0, 12, 7, 3, 7], rhythm = [0, 0.75, 1.5, 2, 2.75, 3.5];
      if (intro || breakdown) {
        put("bass", root, at(0), 1600, 75 * energy);
        for (let i = 0; i < 8; i++) put("piano", root + 24 + chord[[0, 1, 2, 1][i % 4]!]!, at(i / 2), 320, 52 + i % 3 * 8);
        for (const [i, beat] of [0, 2].entries()) put("guitar", root + 12 + chord[i]!, at(beat), 800, 61);
      } else {
        rhythm.forEach((beat, i) => {
          put("bass", root + (i % 3 === 2 ? 12 : 0), at(beat), 170, 104 - i * 3);
          put("guitar", root + 12 + riff[(i + part) % riff.length]!, at(beat), 190, 94 - i * 3);
          put("guitar", root + 19, at(beat, 11), 170, 66);
        });
        comp(0, 820, 90); comp(2, 800, 85);
        if (section === 3) for (const [i, beat] of [0.5, 1.5, 2.5, 3.5].entries()) put("piano", root + 36 + chord[(i + part) % chord.length]!, at(beat), 180, 77);
      }
      if (!intro) {
        for (const beat of (breakdown ? [0, 2.75] : [0, 0.75, 2, 2.75])) hit(36, beat, 112);
        for (const beat of (breakdown ? [2] : [1, 3])) hit(38, beat, 112);
        for (let i = 0; i < (breakdown ? 4 : 8); i++) hit(section === 3 ? 51 : 42, i * (breakdown ? 1 : 0.5), 70 + (i % 2 ? -14 : 9));
      } else for (const beat of [0, 2]) hit(43, beat, 55);
    }
    if (part === 7 && !intro) {
      const fillStart = house && breakdown ? 3.5 : 3;
      lane(project, "drums").notes = lane(project, "drums").notes.filter(note =>
        note.tick < at(fillStart) || ![38, 50, 47, 43].includes(note.pitch));
      for (let i = 0; i < 4; i++) put("drums", [38, 50, 47, 43][i]!, at(fillStart + i * (4 - fillStart) / 4), 45, (71 + i * 9) * energy);
    }
    if ([4, 8, 24].includes(bar)) hit(49, 0, 106);
    if (bar === 31) {
      const end = 31 * BAR + 2 * PPQ;
      for (const track of project.tracks) {
        track.notes = track.notes.filter(note => note.tick < end).map(note => ({ ...note, duration: Math.min(note.duration, end - note.tick) }));
      }
      put("bass", roots[0]!, end, 780, 103);
      for (const interval of voicings[0]!) put("piano", roots[0]! + 12 + interval, end, 850, 85);
      put("guitar", roots[0]! + 24, end + 10, 790, 78);
      put("drums", 36, end, 60, 110); put("drums", 49, end, 90, 100);
    }
  }
  for (const track of project.tracks) {
    const nextOnset = new Map<number, number>();
    for (const note of [...track.notes].sort((a, b) => b.tick - a.tick)) {
      const next = nextOnset.get(note.pitch);
      if (next !== undefined && next > note.tick) note.duration = Math.min(note.duration, next - note.tick);
      nextOnset.set(note.pitch, note.tick);
    }
  }
  return readProject(project);
}
