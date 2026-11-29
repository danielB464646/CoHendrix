import { describe, expect, it } from 'vitest'
import { crossingBarScore, drumsScore, makeScore } from '../test-scores'
import { barIndexAt, barSpan, barsWithNotes } from './bars'

const fourFour = { numerator: 4, denominator: 4 }
const sixEight = { numerator: 6, denominator: 8 }
const q = (numerator: number, denominator = 1) => ({ numerator, denominator })

describe('barIndexAt', () => {
  it('uses 4 quarters per bar in 4/4 and 3 in 6/8', () => {
    expect(barIndexAt(q(0), fourFour)).toBe(0)
    expect(barIndexAt(q(15, 4), fourFour)).toBe(0)
    expect(barIndexAt(q(4), fourFour)).toBe(1)
    expect(barIndexAt(q(3), sixEight)).toBe(1)
    expect(barIndexAt(q(11, 4), sixEight)).toBe(0)
  })
})

describe('barSpan', () => {
  it('does not count the next bar for a note ending on a bar line', () => {
    expect(barSpan(q(2), q(4), fourFour)).toEqual([0, 0])
  })

  it('covers every bar a long note crosses', () => {
    expect(barSpan(q(3), q(9), fourFour)).toEqual([0, 2])
  })

  it('keeps a note with no length in its start bar', () => {
    expect(barSpan(q(4), q(4), fourFour)).toEqual([1, 1])
  })
})

describe('barsWithNotes', () => {
  it('marks both bars for the contract fixture that crosses a bar line', () => {
    expect(barsWithNotes(crossingBarScore).get('track-1-1')).toEqual(
      new Set([0, 1]),
    )
  })

  it('keeps drum notes on the drum track', () => {
    const bars = barsWithNotes(drumsScore)
    expect(bars.get('track-0-10')).toEqual(new Set([0]))
    expect(bars.get('track-0-1')).toEqual(new Set([0]))
  })

  it('gives an empty set to a track without notes', () => {
    const score = makeScore(2, 2, [{ track: 0, start: 0, end: 1 }])
    expect(barsWithNotes(score).get('track-1')).toEqual(new Set())
  })
})
