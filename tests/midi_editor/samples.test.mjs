import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { TRACKS, lane } from "../../src/midi_editor/src/model.ts";
import { SAMPLES, createSample, samplePath } from "../../src/midi_editor/src/samples.ts";
import { applyImport, parseMidi } from "../../src/midi_editor/src/midi.ts";
import { createEditorServer } from "../../src/midi_editor/server.ts";

const notes = (project, id) => lane(project, id).notes.map(({ id, ...note }) => note)
  .sort((a, b) => a.tick - b.tick || a.pitch - b.pitch || a.duration - b.duration || a.velocity - b.velocity);
test("every bundled MIDI sample preserves its composition and aligns with its set", async () => {
  for (const sample of SAMPLES) {
    const expected = createSample(sample.id);
    for (const instrument of ["project", ...TRACKS.map(track => track.id)]) {
      const path = new URL(`../../src/midi_editor/public${samplePath(sample.id, instrument)}`, import.meta.url);
      const parsed = parseMidi(new Uint8Array(await readFile(path)), sample.name);
      const restored = applyImport(parsed, Object.fromEntries(parsed.parts.map(part => [part.id, part.suggested])));
      assert.equal(restored.bars, sample.bars);
      assert.deepEqual(restored.tempos, expected.tempos);
      assert.ok(Math.abs(60000000 / restored.tempos[0].us - sample.bpm) < 0.001);
      assert.equal(parsed.parts.length, instrument === "project" ? 4 : 1);
      for (const track of TRACKS) {
        assert.deepEqual(notes(restored, track.id), instrument === "project" || instrument === track.id ? notes(expected, track.id) : [], `${sample.id}/${instrument}/${track.id}`);
      }
    }
  }
});
test("sample styles contain distinct instrument patterns, not four copies of the starter", () => {
  for (const track of TRACKS) {
    const fingerprints = SAMPLES.map(sample => JSON.stringify(notes(createSample(sample.id), track.id)));
    assert.equal(new Set(fingerprints).size, SAMPLES.length);
  }
});
test("only explicit sample URLs are downloadable; they are valid local MIDI files", async t => {
  const server = createEditorServer(); server.listen(0, "127.0.0.1"); await once(server, "listening");
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const url = `http://127.0.0.1:${server.address().port}`;
  for (const sample of SAMPLES) {
    const response = await fetch(url + samplePath(sample.id));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-disposition"), /attachment/);
    assert.match(response.headers.get("content-type"), /audio\/midi/);
    assert.equal(parseMidi(new Uint8Array(await response.arrayBuffer()), sample.name).parts.length, 4);
  }
  assert.equal((await fetch(url + "/samples/not-a-set/project.mid")).status, 404);
  assert.equal((await fetch(url + "/samples/house-lift/../../server.ts")).status, 404);
});
