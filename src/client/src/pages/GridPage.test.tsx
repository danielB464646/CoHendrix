import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Score } from '../api/types'
import GridPage from './GridPage'

const score: Score = {
  midi_type: 1,
  source_track_count: 1,
  time_signature: { numerator: 4, denominator: 4 },
  duration: { numerator: 8, denominator: 1 },
  tracks: [
    { id: 't0', name: 'Bass', source_track: 0, channel: 0, is_drum: false },
  ],
  notes: [],
  tempo_events: [],
  midi_events: [],
  bar_count: 2,
}

describe('GridPage', () => {
  it('summarises the Score it is given', () => {
    render(<GridPage score={score} />)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Track × bar grid' }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 tracks, 2 bars.')).toBeInTheDocument()
  })

  it('says when no sketch is loaded', () => {
    render(<GridPage score={null} />)
    expect(screen.getByText('No sketch uploaded yet.')).toBeInTheDocument()
  })
})
