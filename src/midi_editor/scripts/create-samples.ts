import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { SAMPLES, createSample } from "../src/samples.ts";
import { TRACKS, lane } from "../src/model.ts";
import { exportMidi, parseMidi } from "../src/midi.ts";

const root = fileURLToPath(new URL("../public/samples/", import.meta.url));
for (const sample of SAMPLES) {
  const project = createSample(sample.id), destination = join(root, sample.id);
  await mkdir(destination, { recursive: true });
  for (const instrument of ["project", ...TRACKS.map(track => track.id)] as const) {
    const bytes = exportMidi(project, instrument === "project" ? undefined : instrument);
    const parsed = parseMidi(bytes, project.name);
    const expected = instrument === "project" ? project.tracks.reduce((sum, track) => sum + track.notes.length, 0) : lane(project, instrument).notes.length;
    if (parsed.parts.reduce((sum, part) => sum + part.notes.length, 0) !== expected) throw new Error(`Unexpected exported note count for ${sample.id}/${instrument}.`);
    await writeFile(join(destination, `${instrument}.mid`), bytes);
  }
  console.log(`${sample.name}: ${project.bars} bars at ${sample.bpm} BPM; full project + bass/piano/guitar/drums.`);
}
console.log(`Created ${SAMPLES.length * 5} local MIDI files. Original deterministic demo patterns, not imported songs or LLM output.`);
