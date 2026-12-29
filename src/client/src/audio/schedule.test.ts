import { describe, expect, it } from 'vitest'
import type { MidiEvent, Score, TempoEvent } from '../api/types'
import { makeScore } from '../test-scores'
import { positionAt, schedulePlayback } from './schedule'

function tempo(at: number, microseconds: number): TempoEvent {
  return {
    source_track: 0,
    event_index: 0,
    time: { numerator: at, denominator: 1 },
    microseconds_per_quarter: microseconds,
  }
}

/** Controller 64 events in file order: [quarter, value, channel, source track]. */
function withPedal(
  score: Score,
  ...events: [at: number, value: number, channel?: number, source?: number][]
): Score {
  const hex = (byte: number) => byte.toString(16).padStart(2, '0')
  return {
    ...score,
    midi_events: events.map(
      ([at, value, channel = 1, source = 0], i): MidiEvent => ({
        source_track: source,
        event_index: 1000 + i,
        time: { numerator: at, denominator: 1 },
        type: 'control_change',
        message_hex: `${hex(0xb0 + channel - 1)}40${hex(value)}`,
      }),
    ),
  }
}

const times = (notes: ReturnType<typeof schedulePlayback>) =>
  notes.map(({ time, duration }) => [time, duration])

describe('schedulePlayback', () => {
  it('plays piano channels as a piano, from the program change on', () => {
    const program = (at: number, hex: string): MidiEvent => ({
      source_track: 0,
      event_index: 1000 + at,
      time: { numerator: at, denominator: 1 },
      type: 'program_change',
      message_hex: hex,
    })
    const score = {
      ...makeScore(1, 3, [
        { track: 0, start: 0, end: 1 }, // channel 1: piano, then flute
        { track: 0, start: 2, end: 3 },
        { track: 1, start: 3, end: 4 }, // channel 2: no instrument named
      ]),
      midi_events: [program(0, 'c007'), program(2, 'c049')],
    }
    expect(schedulePlayback(score).map((note) => note.voice)).toEqual([
      'piano',
      'lead',
      'lead',
    ])
  })

  it('uses 120 BPM when the sketch has no tempo', () => {
    const score = makeScore(1, 1, [{ track: 0, start: 1, end: 3 }])
    expect(times(schedulePlayback(score))).toEqual([[0.5, 1]])
  })

  it('follows a tempo change in the middle of a note', () => {
    const score = {
      ...makeScore(1, 1, [
        { track: 0, start: 1, end: 3 },
        { track: 0, start: 3, end: 4 },
      ]),
      tempo_events: [tempo(0, 1_000_000), tempo(2, 500_000)],
    }
    expect(times(schedulePlayback(score))).toEqual([
      [1, 1.5],
      [2.5, 0.5],
    ])
  })

  it('plays only the chosen bars, cutting notes at both edges', () => {
    const score = makeScore(3, 1, [
      { track: 0, start: 0, end: 4 }, // ends on the bar line: not heard
      { track: 0, start: 2, end: 6 }, // already sounding
      { track: 0, start: 7, end: 10 }, // goes on past the end
      { track: 0, start: 8, end: 9 }, // after the end
    ])
    expect(times(schedulePlayback(score, { startBar: 2, endBar: 2 }))).toEqual([
      [0, 1],
      [1.5, 0.5],
    ])
  })

  it('plays only the chosen tracks', () => {
    const score = makeScore(1, 2, [
      { track: 0, start: 0, end: 1 },
      { track: 1, start: 1, end: 2 },
    ])
    const bars = { startBar: 1, endBar: 1 }
    expect(
      times(schedulePlayback(score, { ...bars, trackIds: ['track-1'] })),
    ).toEqual([[0.5, 0.5]])
  })

  it('gives drums and low notes their own voice', () => {
    const score = makeScore(
      1,
      2,
      [
        { track: 0, start: 0, end: 1 },
        { track: 0, start: 1, end: 2 },
        { track: 1, start: 2, end: 3 },
      ],
      true,
    )
    score.notes[0].pitch = 36
    expect(schedulePlayback(score).map((note) => note.voice)).toEqual([
      'bass',
      'lead',
      'drums',
    ])
  })
})

// One quarter note is 0.5 s.
describe('schedulePlayback with the sustain pedal', () => {
  const oneNote = makeScore(2, 1, [{ track: 0, start: 0, end: 1 }])

  it('holds a note that ends while the pedal is down until it is lifted', () => {
    const score = withPedal(oneNote, [0, 127], [3, 0])
    expect(times(schedulePlayback(score))).toEqual([[0, 1.5]])
  })

  it('leaves a note alone when the pedal is up at its end', () => {
    const score = makeScore(2, 1, [
      { track: 0, start: 0, end: 3 }, // outlasts the pedal
      { track: 0, start: 4, end: 5 }, // after it
    ])
    expect(times(schedulePlayback(withPedal(score, [1, 127], [2, 0])))).toEqual(
      [
        [0, 1.5],
        [2, 0.5],
      ],
    )
  })

  it('counts a value of 64 or more as down', () => {
    expect(
      times(schedulePlayback(withPedal(oneNote, [0, 63], [3, 0]))),
    ).toEqual([[0, 0.5]])
    expect(
      times(schedulePlayback(withPedal(oneNote, [0, 64], [2, 90], [3, 63]))),
    ).toEqual([[0, 1.5]])
  })

  it('ignores other controllers', () => {
    const score = withPedal(oneNote, [0, 127])
    score.midi_events[0].message_hex = 'b0017f'
    expect(times(schedulePlayback(score))).toEqual([[0, 0.5]])
  })

  it('stops a held note when its pitch is played again', () => {
    const score = makeScore(2, 1, [
      { track: 0, start: 0, end: 1 },
      { track: 0, start: 1, end: 2 }, // another pitch: stops nothing
      { track: 0, start: 2, end: 3 },
    ])
    score.notes[1].pitch = 64
    expect(times(schedulePlayback(withPedal(score, [0, 127], [4, 0])))).toEqual(
      [
        [0, 1],
        [0.5, 1.5],
        [1, 1],
      ],
    )
  })

  it('does not hold a note past the same pitch starting as it ends', () => {
    const score = makeScore(1, 1, [
      { track: 0, start: 0, end: 1 },
      { track: 0, start: 1, end: 2 },
    ])
    expect(times(schedulePlayback(withPedal(score, [0, 127], [3, 0])))).toEqual(
      [
        [0, 0.5],
        [0.5, 1],
      ],
    )
  })

  it('never shortens a note whose pitch is played again before it ends', () => {
    const score = makeScore(2, 1, [
      { track: 0, start: 0, end: 3 },
      { track: 0, start: 1, end: 2 },
    ])
    expect(times(schedulePlayback(withPedal(score, [0, 127], [4, 0])))).toEqual(
      [
        [0, 2],
        [0.5, 1.5],
      ],
    )
  })

  it('releases old notes when the pedal is lifted and pressed at once', () => {
    const score = makeScore(2, 1, [
      { track: 0, start: 0, end: 1 },
      { track: 0, start: 1, end: 2 }, // ends with the pedal change
      { track: 0, start: 2, end: 3 }, // held by the new press
    ])
    score.notes.forEach((note, i) => (note.pitch = 60 + i))
    const pedal = withPedal(score, [0, 127], [2, 0], [2, 127], [5, 0])
    expect(times(schedulePlayback(pedal))).toEqual([
      [0, 1],
      [0.5, 0.5],
      [1, 1.5],
    ])
  })

  it('follows the file order of pedal events at one instant', () => {
    // Pressed and lifted at once: up from there on.
    const score = withPedal(oneNote, [0, 127], [0, 0], [4, 0])
    score.midi_events.reverse()
    expect(times(schedulePlayback(score))).toEqual([[0, 0.5]])
  })

  it('does not hold a note that ends as the pedal is pressed', () => {
    const score = withPedal(oneNote, [1, 127], [3, 0])
    expect(times(schedulePlayback(score))).toEqual([[0, 0.5]])
  })

  it('holds to the end of the sketch when the pedal is never lifted', () => {
    const score = withPedal(oneNote, [0, 127])
    expect(times(schedulePlayback(score))).toEqual([[0, 4]])
  })

  it('follows a tempo change while a note is held', () => {
    const score = {
      ...withPedal(oneNote, [0, 127], [4, 0]),
      tempo_events: [tempo(2, 1_000_000)],
    }
    expect(times(schedulePlayback(score))).toEqual([[0, 3]])
  })

  it('applies to one channel only, and never to drums', () => {
    const score = makeScore(
      1,
      3,
      [
        { track: 0, start: 0, end: 1 },
        { track: 1, start: 1, end: 2 },
        { track: 2, start: 2, end: 3 },
      ],
      true,
    )
    const pedal = withPedal(score, [0, 127, 2], [0, 127, 10])
    expect(times(schedulePlayback(pedal))).toEqual([
      [0, 0.5],
      [0.5, 1.5],
      [1, 0.5],
    ])
  })

  describe('with two source tracks on one channel', () => {
    const shared = makeScore(2, 2, [
      { track: 0, start: 0, end: 1 },
      { track: 1, start: 0, end: 1 },
      { track: 0, start: 2, end: 3 },
    ])
    shared.source_track_count = 2
    shared.tracks[1].source_track = 1
    shared.tracks[1].channel = 1
    shared.notes[1].pitch = 48
    const score = withPedal(shared, [0, 127], [4, 0])

    it('holds the notes of both', () => {
      expect(times(schedulePlayback(score))).toEqual([
        [0, 1],
        [0, 2],
        [1, 1],
      ])
    })

    it('plays one marked track as it sounds with the others', () => {
      const bars = { startBar: 1, endBar: 2 }
      // The pedal is in the other track.
      expect(
        times(schedulePlayback(score, { ...bars, trackIds: ['track-1'] })),
      ).toEqual([[0, 2]])
      // The same pitch in the other track still ends a held note.
      const again = {
        ...score,
        notes: score.notes.map((note) => ({ ...note, pitch: 60 })),
      }
      expect(
        times(schedulePlayback(again, { ...bars, trackIds: ['track-1'] })),
      ).toEqual([[0, 1]])
    })
  })

  it('plays held notes into the chosen bars and cuts them at the end', () => {
    const bar2 = { startBar: 2, endBar: 2 }
    const score = makeScore(3, 1, [{ track: 0, start: 0, end: 1 }])
    const play = (lift: number) =>
      times(schedulePlayback(withPedal(score, [0, 127], [lift, 0]), bar2))
    expect(play(6)).toEqual([[0, 1]])
    expect(play(10)).toEqual([[0, 2]])
    expect(play(4)).toEqual([]) // lifted on the bar line: not heard
  })
})

describe('positionAt', () => {
  it('follows the tempo, from the first chosen bar', () => {
    const score = {
      ...makeScore(4, 1, []),
      // Bar 1 takes 4 s and every later bar 2 s.
      tempo_events: [tempo(0, 1_000_000), tempo(4, 500_000)],
    }
    expect(positionAt(score, 2)).toBeCloseTo(0.5, 4)
    expect(positionAt(score, 5)).toBeCloseTo(1.5, 4)
    expect(positionAt(score, 1, { startBar: 3, endBar: 4 })).toBeCloseTo(2.5, 4)
  })

  it('stays inside the chosen bars', () => {
    const score = makeScore(4, 1, [])
    expect(positionAt(score, 99, { startBar: 2, endBar: 2 })).toBeCloseTo(2, 4)
    expect(positionAt(score, 0)).toBeCloseTo(0, 4)
  })
})
