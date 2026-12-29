import { describe, expect, it } from 'vitest'
import { makeScore } from '../test-scores'
import { notePaths } from './notes'

/** [left, top, width, height] of each box in a path. */
function boxes(path: string | undefined): number[][] {
  return [...(path ?? '').matchAll(/M(\S+) (\S+)h(\S+?)v(\S+?)h/g)].map((box) =>
    box.slice(1).map(Number),
  )
}

describe('notePaths', () => {
  it('places notes by time, and splits a note at the bar line', () => {
    const score = makeScore(2, 2, [
      { track: 0, start: 1, end: 2 },
      { track: 0, start: 3, end: 6 },
    ])
    const bars = notePaths(score).get('track-0')
    expect(boxes(bars?.get(0)).map(([left, , width]) => [left, width])).toEqual(
      [
        [25, 23.5],
        [75, 23.5],
      ],
    )
    expect(boxes(bars?.get(1)).map(([left, , width]) => [left, width])).toEqual(
      [[0, 48.5]],
    )
    expect(notePaths(score).has('track-1')).toBe(false)
  })

  it('keeps a note in place when another version reaches higher', () => {
    const before = makeScore(1, 1, [{ track: 0, start: 0, end: 1 }])
    const after = makeScore(1, 1, [
      { track: 0, start: 0, end: 1 },
      { track: 0, start: 1, end: 2 },
    ])
    after.notes[1].pitch = 90
    const [same] = boxes(notePaths(before, after).get('track-0')?.get(0))
    expect(boxes(notePaths(after, before).get('track-0')?.get(0))[0]).toEqual(
      same,
    )
  })

  it('puts higher pitches higher, inside the cell', () => {
    const score = makeScore(1, 1, [
      { track: 0, start: 0, end: 1 },
      { track: 0, start: 1, end: 2 },
    ])
    score.notes[0].pitch = 40
    score.notes[1].pitch = 80
    const [low, high] = boxes(notePaths(score).get('track-0')?.get(0))
    expect(high[1]).toBe(0)
    expect(low[1] + low[3]).toBeCloseTo(100, 0)
  })
})
