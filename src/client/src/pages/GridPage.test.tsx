import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { crossingBarScore } from '../test-scores'
import GridPage from './GridPage'

describe('GridPage', () => {
  it('summarises the Score and shows its grid', () => {
    render(<GridPage score={crossingBarScore} />)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Track × bar grid' }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 track, 2 bars in 6/8.')).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('says when no sketch is loaded', () => {
    render(<GridPage score={null} />)
    expect(screen.getByText(/^No sketch uploaded yet\./)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
