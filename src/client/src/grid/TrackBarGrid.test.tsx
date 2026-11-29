import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { crossingBarScore, drumsScore, makeScore } from '../test-scores'
import TrackBarGrid from './TrackBarGrid'

/** The table row for the track whose name starts with `name`. */
function row(name: string): HTMLElement {
  const header = screen.getByRole('rowheader', { name: new RegExp(`^${name}`) })
  const tr = header.closest('tr')
  if (!tr) throw new Error(`No row for ${name}`)
  return tr
}

/** For each bar of a row: true when the cell shows notes. */
function cells(name: string): boolean[] {
  return within(row(name))
    .getAllByRole('cell')
    .map((cell) => cell.getAttribute('data-notes') === 'true')
}

describe('TrackBarGrid', () => {
  it('shows an empty track as a row of empty cells', () => {
    render(
      <TrackBarGrid
        score={makeScore(3, 2, [{ track: 0, start: 4, end: 6 }])}
      />,
    )
    expect(cells('Track 1')).toEqual([false, true, false])
    expect(cells('Track 2')).toEqual([false, false, false])
    expect(
      within(row('Track 2')).getByRole('cell', { name: 'Bar 3: empty' }),
    ).toBeInTheDocument()
  })

  it('marks a drum track and fills the bars it plays in', () => {
    render(<TrackBarGrid score={drumsScore} />)
    const drums = row('Sketch \\(ch\\. 10\\)')
    expect(within(drums).getByText('Drums')).toBeInTheDocument()
    expect(drums).toHaveAttribute('data-drum', 'true')
    expect(cells('Sketch \\(ch\\. 10\\)')).toEqual([true])
    expect(row('Sketch \\(ch\\. 1\\)')).toHaveAttribute('data-drum', 'false')
  })

  it('fills both bars for a note crossing the bar line', () => {
    render(<TrackBarGrid score={crossingBarScore} />)
    expect(
      screen.getAllByRole('columnheader').map((th) => th.textContent),
    ).toEqual(['Track', '1', '2'])
    expect(
      within(row(crossingBarScore.tracks[0].name)).getAllByRole('cell', {
        name: /notes$/,
      }),
    ).toHaveLength(2)
  })

  it('renders a 16-bar × 4-track sketch', () => {
    const notes = Array.from({ length: 16 }, (_, bar) => [
      { track: 0, start: bar * 4, end: bar * 4 + 4 },
      { track: 3, start: bar * 4, end: bar * 4 + 0.5 },
    ]).flat()
    render(<TrackBarGrid score={makeScore(16, 4, notes, true)} />)

    expect(screen.getAllByRole('columnheader')).toHaveLength(17)
    expect(screen.getAllByRole('cell')).toHaveLength(64)
    expect(cells('Track 1').every(Boolean)).toBe(true)
    expect(cells('Track 2').some(Boolean)).toBe(false)
    expect(cells('Drums').every(Boolean)).toBe(true)
  })
})
