import { test } from "node:test";
import assert from "node:assert/strict";
import { Player } from "../../src/midi_editor/src/audio.ts";
import { BAR, emptyProject, lane } from "../../src/midi_editor/src/model.ts";

test("live mute/solo changes gain without stopping or rescheduling sustained voices", async t => {
  const parameters = () => ({
    value: 0, events: [],
    cancelAndHoldAtTime(time) { this.events.push(["hold", time]); },
    setValueAtTime(value, time) { this.value = value; this.events.push(["set", value, time]); },
    linearRampToValueAtTime(value, time) { this.value = value; this.events.push(["ramp", value, time]); },
    exponentialRampToValueAtTime(value, time) { this.value = value; this.events.push(["exp", value, time]); },
  });
  let context;
  class Context {
    currentTime = 0;
    state = "running";
    destination = {};
    gains = [];
    oscillators = [];
    constructor() { context = this; }
    async resume() {}
    createDynamicsCompressor() { return { threshold: {}, ratio: {}, connect() {} }; }
    createGain() {
      const gain = { gain: parameters(), connect() {}, disconnect() {} };
      this.gains.push(gain); return gain;
    }
    createBiquadFilter() { return { frequency: {}, connect() {}, disconnect() {} }; }
    createOscillator() {
      const voice = { frequency: {}, starts: [], stops: [], connect() {}, disconnect() {},
        start(at) { this.starts.push(at); }, stop(at) { this.stops.push(at); } };
      this.oscillators.push(voice); return voice;
    }
  }
  for (const [name, value] of Object.entries({ AudioContext: Context, requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}, setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1 })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
  }
  const project = emptyProject("Mixer", 2);
  lane(project, "bass").mute = true;
  lane(project, "bass").notes = [{ id: "sustained", pitch: 36, tick: 0, duration: 120, velocity: 100, pedalChannel: 0 }];
  lane(project, "bass").pedal = [{ channel: 0, tick: 0, value: 127 }, { channel: 0, tick: BAR, value: 0 }];
  lane(project, "piano").notes = [{ id: "chord", pitch: 60, tick: 0, duration: BAR, velocity: 80 }];
  const player = new Player();
  await player.play(project, 0, 2 * BAR, true, () => {}, () => {});
  const outputs = context.gains.slice(0, 4);
  assert.deepEqual(outputs.map(output => output.gain.value), [0, 1, 1, 1]);
  assert.equal(context.oscillators.length, 4, "Even the initially muted sustained bass must be scheduled.");
  assert.ok(Math.abs(context.oscillators[0].stops[0] - 2.13) < 1e-8, "The short bass note rings until pedal-up.");
  const originalVoiceSchedule = context.oscillators.map(voice => ({ starts: [...voice.starts], stops: [...voice.stops] }));
  context.currentTime = 0.5;
  lane(project, "bass").mute = false; lane(project, "bass").solo = true;
  player.setMix(project);
  assert.deepEqual(outputs.map(output => output.gain.value), [1, 0, 0, 0]);
  lane(project, "guitar").solo = true; player.setMix(project);
  assert.deepEqual(outputs.map(output => output.gain.value), [1, 0, 1, 0]);
  lane(project, "bass").mute = true; player.setMix(project);
  assert.deepEqual(outputs.map(output => output.gain.value), [0, 0, 1, 0], "Mute overrides solo on that lane.");
  for (const track of project.tracks) { track.solo = false; track.mute = false; }
  player.setMix(project);
  assert.deepEqual(outputs.map(output => output.gain.value), [1, 1, 1, 1]);
  assert.deepEqual(context.oscillators.map(voice => ({ starts: voice.starts, stops: voice.stops })), originalVoiceSchedule);
  assert.deepEqual(outputs[0].gain.events.at(-1), ["ramp", 1, 0.515]);
  player.stop();
});
