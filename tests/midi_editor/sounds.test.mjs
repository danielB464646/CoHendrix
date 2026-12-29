import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { SOUND_ASSETS, loadSounds, sampleVoice } from "../../src/midi_editor/src/sounds.ts";
import { SAMPLES, createSample } from "../../src/midi_editor/src/samples.ts";

test("all bundled recordings match pinned provenance, size, and SHA-256 manifest", async () => {
  const root = new URL("../../src/midi_editor/public/sounds/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root), "utf8"));
  assert.equal(manifest.assets.length, SOUND_ASSETS.length);
  for (const asset of SOUND_ASSETS) {
    const entry = manifest.assets.find(item => item.source === asset.url);
    assert.ok(entry, asset.path);
    const bytes = await readFile(new URL(entry.file, root));
    assert.equal(bytes.length, entry.bytes);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256);
    assert.ok(["CC BY 3.0", "CC0 1.0"].includes(entry.license));
    assert.match(entry.source, /\/[0-9a-f]{40}\//);
  }
});
test("sample voice transposes the nearest recording and gates melodic notes", () => {
  const params = () => ({ value: 0, events: [],
    setValueAtTime(value, at) { this.events.push(["set", value, at]); },
    linearRampToValueAtTime(value, at) { this.events.push(["ramp", value, at]); } });
  let created, ended = false;
  const context = {
    createBufferSource() { created = { playbackRate: {}, connect() {}, disconnect() {}, start(at) { this.startAt = at; }, stop(at) { this.stopAt = at; } }; return created; },
    createGain() { return { gain: params(), connect() {}, disconnect() {} }; },
  };
  const output = {};
  const source = sampleVoice(context, output, [
    { instrument: "bass", pitch: 40, buffer: { duration: 4 }, scale: 1 },
  ], "bass", { pitch: 52, velocity: 100 }, 2, 0.5, () => { ended = true; });
  assert.equal(source.playbackRate.value, 2);
  assert.equal(source.startAt, 2);
  assert.ok(source.stopAt > 2.5 && source.stopAt < 2.6);
  source.onended();
  assert.equal(ended, true);
});
test("missing sampled assets fail explicitly instead of secretly switching to oscillators", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response("missing", { status: 404 }));
  const context = {};
  await assert.rejects(loadSounds(context), /Basic synth/);
});
test("showcase arrangements have multiple distinct sections and expressive velocities", () => {
  for (const definition of SAMPLES.filter(sample => sample.bars === 32)) {
    const project = createSample(definition.id);
    const fingerprints = [];
    for (let section = 0; section < 4; section++) {
      const start = section * 8 * 1920;
      fingerprints.push(JSON.stringify(project.tracks.map(track => track.notes
        .filter(note => note.tick >= start && note.tick < start + 8 * 1920)
        .map(note => ({ pitch: note.pitch, tick: note.tick - start, duration: note.duration, velocity: note.velocity })))));
    }
    assert.equal(new Set(fingerprints).size, 4, definition.name);
    for (const track of project.tracks) assert.ok(new Set(track.notes.map(note => note.velocity)).size >= 3, `${definition.name}/${track.id}`);
  }
});
