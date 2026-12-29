import { describe, expect, it } from 'vitest'
import { makeScore } from '../test-scores'
import {
  emptyRegion,
  isInRegion,
  regionBetween,
  regionTooLarge,
  toLockedRegion,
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

  it('accepts 16 bars × 4 tracks and refuses more, with the reason', () => {
    const four = tracks.slice(0, 4).map((track) => track.id)
    const largest = { trackIds: four, startBar: 1, endBar: 16 }
    expect(toLockedRegion(largest)).not.toBeNull()

    const tooLong = { ...largest, endBar: 17 }
    expect(toLockedRegion(tooLong)).toBeNull()
    expect(regionTooLarge(tooLong)).toMatch(
      /^This region is 17 bars × 4 tracks/,
    )

    const tooManyTracks = { ...largest, trackIds: tracks.map((t) => t.id) }
    expect(toLockedRegion(tooManyTracks)).toBeNull()
  })
})
