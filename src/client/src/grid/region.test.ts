import { describe, expect, it } from 'vitest'
import { makeScore } from '../test-scores'
import {
  emptyRegion,
  isInRegion,
  regionBetween,
  toLockedRegion,
  withEndBar,
  withStartBar,
} from './region'

const { tracks } = makeScore(20, 5, [])

describe('regionBetween', () => {
  it('gives the same rectangle from either corner', () => {
    const region = { trackIds: ['track-1', 'track-2'], startBar: 3, endBar: 6 }
    const a = { row: 1, bar: 3 }
    const b = { row: 2, bar: 6 }
    expect(regionBetween(a, b, tracks)).toEqual(region)
    expect(regionBetween(b, a, tracks)).toEqual(region)
  })

  it('stops at 16 bars × 4 tracks, in both directions', () => {
    const top = { row: 0, bar: 1 }
    const bottom = { row: 4, bar: 20 }
    expect(regionBetween(top, bottom, tracks)).toEqual({
      trackIds: ['track-0', 'track-1', 'track-2', 'track-3'],
      startBar: 1,
      endBar: 16,
    })
    expect(regionBetween(bottom, top, tracks)).toEqual({
      trackIds: ['track-1', 'track-2', 'track-3', 'track-4'],
      startBar: 5,
      endBar: 20,
    })
  })
})

describe('withStartBar and withEndBar', () => {
  const draft = { trackIds: ['track-0'], startBar: 5, endBar: 10 }

  it('keep the other edge when it fits', () => {
    expect(withStartBar(draft, 3)).toEqual({ ...draft, startBar: 3 })
    expect(withEndBar(draft, 20)).toEqual({ ...draft, endBar: 20 })
  })

  it('move the other edge to stay in order and within 16 bars', () => {
    expect(withStartBar(draft, 12)).toMatchObject({ startBar: 12, endBar: 12 })
    expect(withEndBar(draft, 2)).toMatchObject({ startBar: 2, endBar: 2 })
    const late = { ...draft, startBar: 18, endBar: 20 }
    expect(withStartBar(late, 1)).toMatchObject({ startBar: 1, endBar: 16 })
    expect(withEndBar(draft, 30)).toMatchObject({ startBar: 15, endBar: 30 })
  })
})

describe('isInRegion', () => {
  it('includes both edge bars and only the chosen tracks', () => {
    const draft = { trackIds: ['track-0'], startBar: 2, endBar: 3 }
    expect(
      [1, 2, 3, 4].map((bar) => isInRegion(draft, 'track-0', bar)),
    ).toEqual([false, true, true, false])
    expect(isInRegion(draft, 'track-1', 2)).toBe(false)
  })
})

describe('toLockedRegion', () => {
  it('returns the contract shape', () => {
    expect(
      toLockedRegion({ trackIds: ['track-0'], startBar: 2, endBar: 3 }),
    ).toEqual({ track_ids: ['track-0'], start_bar: 2, end_bar: 3 })
  })

  it('needs at least one track', () => {
    expect(toLockedRegion(emptyRegion)).toBeNull()
  })

  it('accepts 16 bars × 4 tracks and refuses more', () => {
    const four = tracks.slice(0, 4).map((track) => track.id)
    const largest = { trackIds: four, startBar: 1, endBar: 16 }
    expect(toLockedRegion(largest)).not.toBeNull()

    const tooLong = { ...largest, endBar: 17 }
    expect(toLockedRegion(tooLong)).toBeNull()

    const tooManyTracks = { ...largest, trackIds: tracks.map((t) => t.id) }
    expect(toLockedRegion(tooManyTracks)).toBeNull()
  })
})
