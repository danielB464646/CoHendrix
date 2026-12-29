import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { EditResult } from '../api/types'
import { ApiError } from '../api/client'
import { crossingBarScore, makeScore } from '../test-scores'
import GridPage from './GridPage'

const abstained: EditResult = {
  outcome: 'abstained',
  patch: null,
  check: null,
  reason: 'The LLM did not answer in time. Try again.',
  model: null,
}

/** An API whose LLM always gives `result`. */
function stubApi(result: EditResult = abstained) {
  return { requestEdit: vi.fn(async () => result) }
}

describe('GridPage', () => {
  it('summarises the Score and shows its grid', () => {
    render(<GridPage score={crossingBarScore} api={stubApi()} />)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Track × bar grid' }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 track, 2 bars in 6/8.')).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('says when no sketch is loaded', () => {
    render(<GridPage score={null} api={stubApi()} />)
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

  it('sends the region dragged on the grid with the request text', async () => {
    const api = stubApi()
    render(<GridPage score={score} api={api} />)

    drag(cell(3, 6), cell(2, 4))
    fireEvent.change(request(), { target: { value: '  busier bass  ' } })
    fireEvent.click(send())

    expect(api.requestEdit).toHaveBeenCalledExactlyOnceWith(score, {
      region: { track_ids: ['track-1', 'track-2'], start_bar: 4, end_bar: 6 },
      text: 'busier bass',
    })
    await screen.findByText(abstained.reason!)
    expect(markedCells()).toBe(6)
  })

  it('stops marking once the mouse button is released', () => {
    render(<GridPage score={score} api={stubApi()} />)
    drag(cell(1, 1), cell(1, 2))
    fireEvent.pointerEnter(cell(4, 9), { buttons: 0 })
    expect(markedCells()).toBe(2)
  })

  it('takes the region from the form, with tracks that are apart', async () => {
    const api = stubApi()
    render(<GridPage score={score} api={api} />)

    fireEvent.click(screen.getByLabelText('Track 4'))
    fireEvent.click(screen.getByLabelText('Track 1'))
    fireEvent.change(screen.getByLabelText('From bar'), {
      target: { value: '5' },
    })
    expect(screen.getByLabelText('to bar')).toHaveValue('5')
    fireEvent.change(request(), { target: { value: 'thin it out' } })
    fireEvent.click(send())

    expect(api.requestEdit).toHaveBeenCalledExactlyOnceWith(score, {
      region: { track_ids: ['track-0', 'track-3'], start_bar: 5, end_bar: 5 },
      text: 'thin it out',
    })
    await screen.findByText(abstained.reason!)
  })

  it('needs both a region and a request', () => {
    render(<GridPage score={score} api={stubApi()} />)
    expect(send()).toBeDisabled()
    fireEvent.change(request(), { target: { value: 'busier' } })
    expect(send()).toBeDisabled()
    drag(cell(1, 1), cell(1, 1))
    expect(send()).toBeEnabled()
    fireEvent.change(request(), { target: { value: '   ' } })
    expect(send()).toBeDisabled()
  })

  it('refuses a region over 16 bars × 4 tracks and says why (FR25)', () => {
    render(<GridPage score={score} api={stubApi()} />)
    fireEvent.change(request(), { target: { value: 'busier' } })
    drag(cell(1, 1), cell(5, 17))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This region is 17 bars × 5 tracks.',
    )
    expect(send()).toBeDisabled()
  })

  function sendRequest() {
    drag(cell(1, 1), cell(1, 1))
    fireEvent.change(request(), { target: { value: 'busier' } })
    fireEvent.click(send())
  }

  it('says when a checked edit is ready', async () => {
    const region = { track_ids: ['track-0'], start_bar: 1, end_bar: 1 }
    const api = stubApi({
      outcome: 'verified',
      patch: {
        region: { ...region, track_ids: ['track-0'] },
        added: [],
        removed: ['note-0'],
        changed: [],
      },
      check: { verdict: 'pass', violations: [] },
      reason: null,
      model: 'mock',
    })
    render(<GridPage score={score} api={api} />)
    sendRequest()
    expect(screen.getByRole('button', { name: 'Asking…' })).toBeDisabled()
    expect(
      await screen.findByText('Edit ready: it touches no protected bar'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('0 added, 1 removed, 0 changed.'),
    ).toBeInTheDocument()
  })

  it('shows a blocked patch with every violation', async () => {
    const violation = {
      note_id: 'n',
      track_id: 'track-0',
      bar: 2,
      reason: 'Added note n lies outside the locked bars.',
    }
    const api = stubApi({
      ...abstained,
      reason: 'The patch touched protected bars, so it was blocked.',
      check: { verdict: 'fail', violations: [violation] },
    })
    render(<GridPage score={score} api={api} />)
    sendRequest()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Nothing was changed')
    expect(alert).toHaveTextContent(`Bar 2: ${violation.reason}`)
  })

  it('shows why the server refused, and allows another try', async () => {
    const requestEdit = vi.fn().mockRejectedValue(new ApiError(422, 'Too big'))
    render(<GridPage score={score} api={{ requestEdit }} />)
    sendRequest()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The request failed: Too big',
    )
    expect(send()).toBeEnabled()
  })
})
