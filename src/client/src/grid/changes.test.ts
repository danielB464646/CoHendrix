import { describe, expect, it } from 'vitest'
import type { Patch } from '../api/types'
import { makeScore } from '../test-scores'
import { listChanges, pitchName, position } from './changes'

describe('listChanges', () => {
  it('lists added, removed and changed notes in time order', () => {
    const score = makeScore(
      2,
      2,
      [
        { track: 0, start: 4, end: 5 },
        { track: 1, start: 1, end: 2 },
      ],
      true,
    )
    const patch: Patch = {
      region: { track_ids: ['track-0', 'track-1'], start_bar: 1, end_bar: 2 },
      added: [
        {
          id: 'added-1',
          track_id: 'track-0',
          pitch: 61,
          velocity: 90,
          start: { numerator: 11, denominator: 2 },
          end: { numerator: 6, denominator: 1 },
        },
      ],
      removed: ['note-1'],
      changed: [
        {
          note_id: 'note-0',
          pitch: 62,
          velocity: 100,
          start: { numerator: 4, denominator: 1 },
          end: { numerator: 6, denominator: 1 },
        },
      ],
    }
    expect(
      listChanges(score, patch).map(({ kind, track, before, after }) => [
        kind,
        track,
        before,
        after,
      ]),
    ).toEqual([
      [
        'Removed',
        'Drums',
        'drum 60, bar 1 beat 2, length 1, velocity 100',
        null,
      ],
      [
        'Changed',
        'Track 1',
        'C4 (60), bar 2 beat 1, length 1, velocity 100',
        'D4 (62), bar 2 beat 1, length 2, velocity 100',
      ],
      [
        'Added',
        'Track 1',
        null,
        'C#4 (61), bar 2 beat 2.5, length 0.5, velocity 90',
      ],
    ])
  })
})

describe('position and pitchName', () => {
  it('counts beats in the unit of the meter', () => {
    const meter = { numerator: 6, denominator: 8 }
    expect(position({ numerator: 7, denominator: 2 }, meter)).toBe('2 beat 2')
  })

  it('covers the MIDI range', () => {
    expect([pitchName(0), pitchName(127)]).toEqual(['C-1 (0)', 'G9 (127)'])
  })
})
