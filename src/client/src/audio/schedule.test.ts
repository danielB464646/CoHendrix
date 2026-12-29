import { describe, expect, it } from 'vitest'
import type { TempoEvent } from '../api/types'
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

const times = (notes: ReturnType<typeof schedulePlayback>) =>
  notes.map(({ time, duration }) => [time, duration])

describe('schedulePlayback', () => {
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
