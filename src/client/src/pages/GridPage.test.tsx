import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { crossingBarScore, makeScore } from '../test-scores'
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

describe('GridPage: asking for an edit', () => {
  const score = makeScore(20, 5, [{ track: 0, start: 0, end: 4 }])
  const send = () => screen.getByRole('button', { name: 'Ask for an edit' })
  const request = () => screen.getByLabelText('What should change?')

  // Not `getByRole`: it is slow on a table of 100 cells.
  function cell(track: number, bar: number): HTMLElement {
    const rows = screen.getByRole('table').querySelectorAll('tbody tr')
    return rows[track - 1].querySelectorAll('td')[bar - 1]
  }

  function markedCells(): number {
    return screen
      .getByRole('table')
      .querySelectorAll('td[aria-label$="may change"]').length
  }

  function drag(from: HTMLElement, to: HTMLElement) {
    fireEvent.pointerDown(from, { button: 0, buttons: 1 })
    fireEvent.pointerEnter(to, { buttons: 1 })
    fireEvent.pointerUp(to)
  }

  it('sends the region dragged on the grid with the request text', () => {
    const onRequest = vi.fn()
    render(<GridPage score={score} onRequest={onRequest} />)

    drag(cell(3, 6), cell(2, 4))
    fireEvent.change(request(), { target: { value: '  busier bass  ' } })
    fireEvent.click(send())

    expect(onRequest).toHaveBeenCalledExactlyOnceWith({
      region: { track_ids: ['track-1', 'track-2'], start_bar: 4, end_bar: 6 },
      text: 'busier bass',
    })
    expect(markedCells()).toBe(6)
  })

  it('stops marking once the mouse button is released', () => {
    render(<GridPage score={score} />)
    drag(cell(1, 1), cell(1, 2))
    fireEvent.pointerEnter(cell(4, 9), { buttons: 0 })
    expect(markedCells()).toBe(2)
  })

  it('takes the region from the form, with tracks that are apart', () => {
    const onRequest = vi.fn()
    render(<GridPage score={score} onRequest={onRequest} />)

    fireEvent.click(screen.getByLabelText('Track 4'))
    fireEvent.click(screen.getByLabelText('Track 1'))
    fireEvent.change(screen.getByLabelText('From bar'), {
      target: { value: '5' },
    })
    expect(screen.getByLabelText('to bar')).toHaveValue('5')
    fireEvent.change(request(), { target: { value: 'thin it out' } })
    fireEvent.click(send())

    expect(onRequest).toHaveBeenCalledExactlyOnceWith({
      region: { track_ids: ['track-0', 'track-3'], start_bar: 5, end_bar: 5 },
      text: 'thin it out',
    })
  })

  it('needs both a region and a request', () => {
    render(<GridPage score={score} onRequest={vi.fn()} />)
    expect(send()).toBeDisabled()
    fireEvent.change(request(), { target: { value: 'busier' } })
    expect(send()).toBeDisabled()
    drag(cell(1, 1), cell(1, 1))
    expect(send()).toBeEnabled()
    fireEvent.change(request(), { target: { value: '   ' } })
    expect(send()).toBeDisabled()
  })

  it('refuses a region over 16 bars × 4 tracks and says why (FR25)', () => {
    render(<GridPage score={score} onRequest={vi.fn()} />)
    fireEvent.change(request(), { target: { value: 'busier' } })
    drag(cell(1, 1), cell(5, 17))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This region is 17 bars × 5 tracks.',
    )
    expect(send()).toBeDisabled()
  })
})
