import type { Limiter } from 'tone'
import { drumFor, loadDrums, type Drums } from './drums'
import { loadPiano, type Piano } from './piano'
import type { PlayedNote } from './schedule'

export interface Player {
  /** Plays the notes, replacing anything already playing. */
  play(notes: PlayedNote[], onEnd: () => void): Promise<void>
  stop(): void
  /** Holds the place, so `resume` goes on from there. */
  pause(): void
  resume(): void
  /** Seconds since the first bar began to sound, or `null` when stopped.
   * It stands still while paused. */
  elapsed(): number | null
}

type Tone = typeof import('tone')
type Trigger = (note: PlayedNote, time: number) => void

const SHORTEST = 0.05
const LEAD_IN = 0.1
const PIANO_VOLUME = 6 // decibels
const DRUMS_VOLUME = 4
// The limiter lets short peaks through; this keeps them from distorting.
const HEADROOM = -2

/**
 * Plays notes in the browser (FR21): pianos and drums with recordings,
 * everything else with simple synths. Nothing is recorded.
 */
export function createPlayer(): Player {
  let tone: Tone | null = null
  let trigger: Trigger | null = null
  let releaseSynths = () => {}
  let output: Limiter | null = null
  let piano: Piano | null = null
  let drums: Drums | null = null
  let run = 0

  function releaseAll() {
    releaseSynths()
    piano?.releaseAll()
    drums?.releaseAll()
  }

  function stop() {
    run += 1
    if (!tone) return
    tone.getTransport().stop()
    tone.getTransport().cancel()
    releaseAll()
  }

  return {
    stop,
    elapsed() {
      const transport = tone?.getTransport()
      if (!tone || !transport || transport.state === 'stopped') return null
      if (transport.state === 'paused') {
        return Math.max(transport.seconds - LEAD_IN, 0)
      }
      // What is heard now, not what is being prepared.
      const now = tone.getContext().immediate()
      return Math.max(transport.getSecondsAtTime(now) - LEAD_IN, 0)
    },
    pause() {
      tone?.getTransport().pause()
      releaseAll()
    },
    resume() {
      tone?.getTransport().start()
    },
    async play(notes, onEnd) {
      stop()
      const current = run
      // Loaded on the first press, so it stays out of the main bundle.
      const loaded = await import('tone')
      await loaded.start()
      if (current !== run) return
      tone = loaded
      output ??= new loaded.Limiter(-3).connect(
        new loaded.Volume(HEADROOM).toDestination(),
      )
      if (!trigger) {
        ;({ trigger, releaseAll: releaseSynths } = createSynths(loaded, output))
      }
      // Loaded when first needed. Without recordings the synths play instead.
      const has = (voice: PlayedNote['voice']) =>
        notes.some((note) => note.voice === voice)
      const volume = (decibels: number) =>
        new loaded.Volume(decibels).connect(output!)
      const [pianoSound, drumSounds] = await Promise.all([
        !piano && has('piano')
          ? loadPiano(loaded, volume(PIANO_VOLUME)).catch(() => null)
          : null,
        !drums && has('drums')
          ? loadDrums(loaded, volume(DRUMS_VOLUME)).catch(() => null)
          : null,
      ])
      piano ??= pianoSound
      drums ??= drumSounds
      if (current !== run) return

      const synths = trigger
      const play: Trigger = (note, time) => {
        if (piano && note.voice === 'piano') {
          const length = Math.max(note.duration, SHORTEST)
          piano.play(note.pitch, note.velocity, length, time)
        } else if (drums && note.voice === 'drums' && drumFor(note.pitch)) {
          drums.play(note.pitch, note.velocity, time)
        } else synths(note, time)
      }
      const transport = loaded.getTransport()
      transport.position = 0
      let end = 0
      for (const note of notes) {
        transport.schedule((time) => play(note, time), LEAD_IN + note.time)
        end = Math.max(end, note.time + note.duration)
      }
      transport.scheduleOnce(() => {
        if (current !== run) return
        stop()
        onEnd()
      }, end + 0.5)
      transport.start()
    },
  }
}

function createSynths(
  tone: Tone,
  output: Limiter,
): {
  trigger: Trigger
  releaseAll: () => void
} {
  const lead = new tone.PolySynth(tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.4, release: 0.2 },
    volume: -14,
  }).connect(output)
  // The filter takes the buzz out of the low notes.
  const lowPass = new tone.Filter(500, 'lowpass').connect(output)
  const bass = new tone.PolySynth(tone.Synth, {
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.1 },
    volume: -12,
  }).connect(lowPass)
  lead.maxPolyphony = 64
  const toms = new tone.PolySynth(tone.MembraneSynth, { volume: -8 }).connect(
    output,
  )
  const snare = new tone.NoiseSynth({
    envelope: { attack: 0.001, decay: 0.15, sustain: 0 },
    volume: -16,
  }).connect(output)
  const highPass = new tone.Filter(7000, 'highpass').connect(output)
  const cymbal = new tone.NoiseSynth({
    envelope: { attack: 0.001, decay: 0.05, sustain: 0 },
    volume: -18,
  }).connect(highPass)

  // A noise synth plays one hit at a time and rejects two at the same moment.
  const lastHit = new Map<unknown, number>()
  function hit(synth: typeof snare, time: number, velocity: number) {
    if (time <= (lastHit.get(synth) ?? -1) + 0.005) return
    lastHit.set(synth, time)
    synth.triggerAttackRelease(0.1, time, velocity)
  }

  return {
    trigger({ voice, pitch, velocity, duration }, time) {
      const length = Math.max(duration, SHORTEST)
      if (voice !== 'drums') {
        const synth = voice === 'bass' ? bass : lead
        const frequency = tone.Frequency(pitch, 'midi').toFrequency()
        synth.triggerAttackRelease(frequency, length, time, velocity)
      } else if (pitch >= 37 && pitch <= 40) {
        hit(snare, time, velocity) // rim, snare, clap
      } else if ([35, 36, 41, 43, 45, 47, 48, 50].includes(pitch)) {
        const frequency = pitch <= 36 ? 45 : 60 + (pitch - 41) * 8 // kick, toms
        toms.triggerAttackRelease(frequency, 0.2, time, velocity)
      } else {
        hit(cymbal, time, velocity) // hats, cymbals, percussion
      }
    },
    releaseAll() {
      lead.releaseAll()
      bass.releaseAll()
      toms.releaseAll()
    },
  }
}
