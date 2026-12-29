import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { BAR, History, demoProject, emptyProject, lane, readProject, timing } from "../../src/midi_editor/src/model.ts";
import { applyImport, exportMidi, parseMidi } from "../../src/midi_editor/src/midi.ts";
import { releaseWithSustain } from "../../src/midi_editor/src/audio.ts";
import { createEditorServer } from "../../src/midi_editor/server.ts";

const musical = project => ({
  bars: project.bars, meter: project.meter, tempos: project.tempos,
  tracks: project.tracks.map(track => ({ id: track.id,
    notes: track.notes.map(({ id, ...note }) => note).sort((a, b) => a.tick - b.tick || a.pitch - b.pitch || a.duration - b.duration || a.velocity - b.velocity),
  })),
});
function roundTrip(project, only) {
  const parsed = parseMidi(exportMidi(project, only), project.name);
  const assignments = Object.fromEntries(parsed.parts.map(part => [part.id, part.suggested]));
  return applyImport(parsed, assignments);
}
test("all four instruments and every note field survive MIDI export/import", () => {
  const project = demoProject();
  assert.deepEqual(musical(roundTrip(project)), musical(project));
  assert.deepEqual(readProject(JSON.parse(JSON.stringify(project))), project);
});
test("individual lane export retains the project timebase and silent tail", () => {
  const project = demoProject();
  for (const id of ["bass", "piano", "guitar", "drums"]) {
    const restored = roundTrip(project, id);
    assert.deepEqual(lane(restored, id).notes.map(({ id, ...note }) => note), lane(project, id).notes.map(({ id, ...note }) => note));
    assert.equal(restored.bars, project.bars);
    assert.equal(restored.tracks.filter(track => track.notes.length).length, 1);
  }
});
test("nested same-pitch overlaps survive note-off ordering without losses", () => {
  const project = emptyProject("Overlaps", 2);
  lane(project, "piano").notes = [
    { id: "outer", pitch: 60, tick: 0, duration: 900, velocity: 100 },
    { id: "inner", pitch: 60, tick: 120, duration: 60, velocity: 80 },
    { id: "poly", pitch: 64, tick: 120, duration: 1000, velocity: 70 },
  ];
  assert.deepEqual(musical(roundTrip(project)), musical(project));
});
test("tempo changes are preserved and timing is invertible", () => {
  const project = demoProject();
  project.tempos = [{ tick: 0, us: 500000 }, { tick: BAR, us: 1000000 }, { tick: 3 * BAR, us: 400000 }];
  const clock = timing(project);
  assert.equal(clock.secondsAt(BAR), 2);
  assert.equal(clock.secondsAt(BAR * 2), 6);
  for (const tick of [0, 17, BAR, BAR * 2 + 120, project.bars * BAR]) assert.ok(Math.abs(clock.tickAt(clock.secondsAt(tick)) - tick) < 1e-8);
  assert.deepEqual(musical(roundTrip(project)), musical(project));
});
test("per-track replacement preserves other lanes, session tempo, and IDs", () => {
  const base = demoProject();
  const source = emptyProject("Replacement", 12);
  source.tempos = [{ tick: 0, us: 700000 }];
  lane(source, "guitar").notes = [{ id: "source", pitch: 0, tick: 10 * BAR, duration: 100, velocity: 1 }];
  const parsed = parseMidi(exportMidi(source, "guitar"), source.name);
  const result = applyImport(parsed, Object.fromEntries(parsed.parts.map(part => [part.id, "bass"])), base, "bass");
  assert.deepEqual(result.tempos, base.tempos);
  assert.equal(result.bars, 12);
  assert.equal(lane(result, "bass").notes[0].pitch, 0);
  for (const track of base.tracks.filter(track => track.id !== "bass")) assert.deepEqual(lane(result, track.id), track);
});
test("per-track import keeps the session meter and extends in destination bars", () => {
  const base = emptyProject("Triple meter session", 2, { numerator: 3, denominator: 8 });
  const source = emptyProject("Common time part", 2);
  lane(source, "piano").notes = [{ id: "note", pitch: 60, tick: 3000, duration: 800, velocity: 95 }];
  const parsed = parseMidi(exportMidi(source, "piano"), source.name);
  const result = applyImport(parsed, { [parsed.parts[0].id]: "piano" }, base, "piano");
  assert.deepEqual(result.meter, base.meter);
  assert.equal(result.bars, 6);
  assert.equal(lane(result, "piano").notes[0].tick, 3000);
});
test("import mapping can merge source parts; skipping every part is explicit failure", () => {
  const project = demoProject(), parsed = parseMidi(exportMidi(project), project.name);
  const merged = applyImport(parsed, Object.fromEntries(parsed.parts.map(part => [part.id, "piano"])));
  assert.equal(lane(merged, "piano").notes.length, project.tracks.reduce((sum, track) => sum + track.notes.length, 0));
  assert.throws(() => applyImport(parsed, Object.fromEntries(parsed.parts.map(part => [part.id, "skip"]))), /at least one/);
  assert.throws(() => applyImport(parsed, {}), /explicit destination/);
});
test("protected regions block additions, deletions, velocity edits, and cross-boundary moves", () => {
  const history = new History(demoProject());
  history.commit(project => { lane(project, "bass").locks = [{ start: 0, end: BAR }]; });
  const before = structuredClone(history.project);
  for (const mutate of [
    project => { lane(project, "bass").notes[0].velocity--; },
    project => { lane(project, "bass").notes.shift(); },
    project => { lane(project, "bass").notes.push({ id: "intruder", pitch: 30, tick: 100, duration: 50, velocity: 80 }); },
    project => { lane(project, "bass").notes[2].tick = BAR - 10; },
    project => { project.tempos[0].us++; },
  ]) {
    assert.throws(() => history.commit(mutate), /protect|Unlock/i);
    assert.deepEqual(history.project, before);
  }
  history.commit(project => { lane(project, "bass").locks = []; });
  history.commit(project => { lane(project, "bass").notes[0].velocity = 20; });
  assert.equal(lane(history.project, "bass").notes[0].velocity, 20);
});
test("undo/redo restores real edits and clears redo after a new edit", () => {
  const history = new History(demoProject()), before = structuredClone(history.project);
  history.commit(project => { lane(project, "piano").notes[0].duration += 120; });
  const after = structuredClone(history.project);
  history.undo(); assert.deepEqual(history.project, before);
  history.redo(); assert.deepEqual(history.project, after);
  history.undo(); history.commit(project => { project.name = "new branch"; });
  assert.equal(history.canRedo, false);
});
test("invalid inputs and shrinking across notes are rejected without truncation", () => {
  const project = demoProject();
  const history = new History(project);
  assert.throws(() => history.commit(draft => { draft.bars = 1; }), /beyond|onset/i);
  for (const mutate of [
    draft => { draft.tracks[0].notes[0].pitch = 128; },
    draft => { draft.tracks[0].notes[0].velocity = 0; },
    draft => { draft.tracks[1].notes[0].id = draft.tracks[0].notes[0].id; },
    draft => { draft.tempos[0].tick = 1; },
    draft => { draft.tracks[0].id = "piano"; },
  ]) { const invalid = structuredClone(project); mutate(invalid); assert.throws(() => readProject(invalid)); }
});
test("saved JSON retains protected regions and mute/solo without changing notes", () => {
  const project = demoProject();
  lane(project, "drums").locks = [{ start: BAR, end: 3 * BAR }];
  lane(project, "bass").solo = true; lane(project, "piano").mute = true;
  assert.deepEqual(readProject(JSON.parse(JSON.stringify(project))), project);
  const parsed = parseMidi(exportMidi(project), project.name);
  const restored = applyImport(parsed, Object.fromEntries(parsed.parts.map(part => [part.id, part.suggested])));
  assert.equal(restored.tracks.reduce((sum, track) => sum + track.notes.length, 0), 202);
  assert.equal(restored.tracks.some(track => track.mute || track.solo || track.locks.length), false);
});
const u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
function fixture(events, { format = 0, ppq = 480, moreTracks = [] } = {}) {
  return new Uint8Array([77, 84, 104, 100, 0, 0, 0, 6, 0, format, 0, 1 + moreTracks.length, ppq >>> 8, ppq & 255,
    ...[events, ...moreTracks].flatMap(track => [77, 84, 114, 107, ...u32(track.length), ...track])]);
}
const end = [0, 255, 47, 0];
const meterEvent = (numerator, exponent, delta = 0) => [delta, 255, 88, 4, numerator, exponent, 24, 8];
test("3/8 import, playback timing and re-export agree on bar boundaries", () => {
  // Off at the end of bar 2; the end-of-track marker leaves one silent bar.
  const bytes = fixture([...meterEvent(3, 3), 0x85, 0x50, 0x90, 64, 88,
    0x85, 0x50, 0x80, 64, 0, 0x85, 0x50, 255, 47, 0]);
  const parsed = parseMidi(bytes, "Triple meter");
  assert.deepEqual(parsed.meter, { numerator: 3, denominator: 8 });
  assert.equal(parsed.bars, 3);
  const project = applyImport(parsed, { [parsed.parts[0].id]: "piano" });
  assert.equal(lane(project, "piano").notes[0].tick, 720);
  assert.equal(lane(project, "piano").notes[0].duration, 720);
  assert.equal(timing(project).secondsAt(720), 0.75);
  assert.equal(timing(project).duration, 2.25);
  assert.deepEqual(musical(roundTrip(project, "piano")), musical(project));
  assert.deepEqual(readProject(JSON.parse(JSON.stringify(project))), project);
  const history = new History(project);
  history.commit(draft => { lane(draft, "piano").locks.push({ start: 720, end: 1440 }); });
  assert.throws(() => history.commit(draft => { lane(draft, "piano").notes[0].velocity--; }), /protected/);
});
test("fixed 6/8 and repeated signatures work; meter changes and conflicts fail", () => {
  const notes = [0, 0x90, 60, 100, 60, 0x80, 60, 0];
  const bytes = fixture([...meterEvent(6, 3), ...notes, ...meterEvent(6, 3, 1), ...end]);
  const fixed = parseMidi(bytes, "Compound meter");
  assert.deepEqual(fixed.meter, { numerator: 6, denominator: 8 });
  assert.throws(() => parseMidi(fixture([...meterEvent(3, 3), ...notes, ...meterEvent(4, 2, 1), ...end]), "Change"), /signature changes/);
  assert.throws(() => parseMidi(fixture([...meterEvent(3, 3), ...meterEvent(6, 3), ...notes, ...end]), "Conflict"), /Conflicting/);
  // No event at tick zero means 4/4, even if the first later event is not 4/4.
  assert.throws(() => parseMidi(fixture([...notes, ...meterEvent(3, 3, 1), ...end]), "Late"), /signature changes/);
  assert.deepEqual(parseMidi(fixture([...notes, ...end]), "No meter").meter, { numerator: 4, denominator: 4 });
  const { meter: _meter, ...oldBackup } = demoProject();
  assert.deepEqual(readProject(oldBackup).meter, { numerator: 4, denominator: 4 });
});
test("format 0 separates MIDI channels and respects running status at other PPQ", () => {
  const bytes = fixture([0, 0xc0, 33, 0, 0x90, 40, 100, 120, 40, 0,
    0, 0x99, 36, 110, 120, 36, 0, ...end], { ppq: 960 });
  const parsed = parseMidi(bytes, "format 0");
  assert.equal(parsed.parts.length, 2);
  assert.equal(parsed.parts[0].suggested, "bass");
  assert.equal(parsed.parts[0].notes[0].duration, 60);
  assert.equal(parsed.parts[1].suggested, "drums");
  assert.equal(parsed.parts[1].notes[0].tick, 60);
});
test("sustain from a separate source track survives 3/8 import, mapping, backup and MIDI re-export", () => {
  const bytes = fixture([...meterEvent(3, 3), 0, 0xb0, 64, 127, 0x85, 0x50, 0xb0, 64, 63, ...end], {
    format: 1, moreTracks: [
      [0, 0x90, 60, 100, 60, 0x80, 60, 0, 0x81, 0x34, 0x90, 60, 90, 60, 0x80, 60, 0, ...end],
      [120, 0x91, 60, 80, 40, 0x81, 60, 0, ...end],
    ],
  });
  const parsed = parseMidi(bytes, "Sustain");
  const project = applyImport(parsed, Object.fromEntries(parsed.parts.map(part => [part.id, "piano"])));
  const releases = p => {
    const track = lane(p, "piano");
    const release = releaseWithSustain(track, 720);
    return track.notes.map(note => [note.tick, note.duration, release(note)]);
  };
  assert.deepEqual(releases(project), [[0, 60, 240], [120, 40, 160], [240, 60, 720]]);
  assert.deepEqual(releases(readProject(JSON.parse(JSON.stringify(project)))), releases(project));
  for (const only of [undefined, "piano"]) {
    const exported = parseMidi(exportMidi(project, only), "Sustain");
    assert.deepEqual(exported.meter, { numerator: 3, denominator: 8 });
    assert.deepEqual(exported.pedal.map(({ tick, value }) => [tick, value]), [[0, 127], [720, 63]]);
    assert.equal(exported.parts.length, 2, "Dry notes must remain on a different channel.");
    assert.deepEqual(releases(roundTrip(project, only)), releases(project));
  }
  const dry = parseMidi(fixture([0, 0x90, 60, 90, 60, 0x80, 60, 0, ...end]), "Dry");
  const replaced = applyImport(dry, { [dry.parts[0].id]: "piano" }, project, "piano");
  assert.deepEqual(lane(replaced, "piano").pedal, []);
});
test("unsupported MIDI, malformed data, and expression loss are not hidden", () => {
  const valid = [0, 0x90, 60, 100, 60, 0x80, 60, 0, ...end];
  for (const bytes of [
    new Uint8Array([1, 2]), fixture(valid, { format: 2 }), fixture(valid, { ppq: 0x8001 }),
    fixture([...meterEvent(0, 3), ...valid]), fixture([...meterEvent(3, 8), ...valid]), fixture(valid).slice(0, -1),
    fixture([0, 60, 100, ...end]), fixture([0, 0x90, 60, 255, ...end]),
  ]) assert.throws(() => parseMidi(bytes, "bad"));
  const parsed = parseMidi(fixture([0, 0xb0, 1, 127, ...valid]), "modulation");
  assert.ok(parsed.warnings.some(warning => warning.includes("unsupported controller")));
});
test("editor serves only its assets and is separate from the model/API server", async t => {
  const server = createEditorServer(); server.listen(0, "127.0.0.1"); await once(server, "listening");
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const url = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(url)).status, 200);
  for (const module of ["main", "model", "midi", "audio"]) {
    const response = await fetch(`${url}/src/${module}.ts`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /javascript/);
    assert.doesNotMatch(await response.text(), /export interface /);
  }
  for (const path of ["/.env", "/server.ts", "/package.json", "/api/generate", "/../midi_exploration/.env"]) {
    assert.equal((await fetch(url + path)).status, 404);
  }
});
