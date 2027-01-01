import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { EditResult, KeyEstimate } from '../api/types'
import { ApiError, type ApiClient } from '../api/client'
import { crossingBarScore, makeScore } from '../test-scores'
import GridPage from './GridPage'

const player = vi.hoisted(() => ({
  play: vi.fn<(notes: unknown[], onEnd: () => void) => Promise<void>>(
    async () => {},
  ),
  stop: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  elapsed: vi.fn<() => number | null>(() => 3),
}))
vi.mock('../audio/player', () => ({ createPlayer: () => player }))

const abstained: EditResult = {
  outcome: 'abstained',
  patch: null,
  score: null,
  check: null,
  reason: 'The LLM did not answer in time. Try again.',
  model: null,
  run_id: null,
}

const modelList = {
  default: 'gemini/a',
  models: [
    { id: 'gemini/a', name: 'Gemini A', family: 'Gemini' },
    { id: 'openrouter/b', name: 'Claude B', family: 'Claude' },
  ],
}

/** An API whose LLM always gives `result`. */
function stubApi(result: EditResult = abstained) {
  return {
    listModels: vi.fn(async () => modelList),
    estimateKey: vi.fn(async (): Promise<KeyEstimate> => ({
      clear: true,
      keys: ['C major'],
    })),
    requestEdit: vi.fn<ApiClient['requestEdit']>(async () => result),
    recordDecision: vi.fn(async () => {}),
    exportMidi: vi.fn(async () => new Blob(['MThd'])),
  }
}

describe('GridPage', () => {
  it('summarises the Score and shows its grid', () => {
    render(
      <GridPage
        onScoreChange={vi.fn()}
        score={crossingBarScore}
        api={stubApi()}
      />,
    )
    expect(
      screen.getByRole('heading', { level: 2, name: 'Track × bar grid' }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 track, 2 bars in 6/8.')).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('says when no sketch is loaded', () => {
    render(<GridPage onScoreChange={vi.fn()} score={null} api={stubApi()} />)
    expect(screen.getByText(/^No sketch uploaded yet\./)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

describe('GridPage: the key', () => {
  const page = (api: ReturnType<typeof stubApi>, score = crossingBarScore) => (
    <GridPage onScoreChange={vi.fn()} score={score} api={api} />
  )

  it.each<[KeyEstimate, string]>([
    [{ clear: true, keys: ['E-flat major'] }, 'Key: probably E-flat major.'],
    [
      { clear: false, keys: ['C major', 'A minor', 'F major'] },
      'Key: unclear. Closest: C major, A minor, F major.',
    ],
    [{ clear: false, keys: [] }, 'Key: too few notes to tell.'],
  ])('says %o as "%s"', async (key, text) => {
    const api = stubApi()
    api.estimateKey.mockResolvedValue(key)
    render(page(api))
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('asks again for an edited sketch and drops the old key', async () => {
    const api = stubApi()
    const { rerender } = render(page(api))
    await screen.findByText('Key: probably C major.')

    api.estimateKey.mockResolvedValue({ clear: true, keys: ['C minor'] })
    const edited = { ...crossingBarScore }
    rerender(page(api, edited))
    expect(screen.queryByText(/C major/)).not.toBeInTheDocument()
    expect(
      await screen.findByText('Key: probably C minor.'),
    ).toBeInTheDocument()
    expect(api.estimateKey).toHaveBeenLastCalledWith(edited)
  })

  it('works without a key when the server cannot give one', async () => {
    const api = stubApi()
    api.estimateKey.mockRejectedValue(new ApiError(500, 'Down'))
    await act(async () => render(page(api)))
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.queryByText(/^Key:/)).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('GridPage: asking for an edit', () => {
  const score = makeScore(20, 5, [{ track: 0, start: 0, end: 4 }])
  const send = () => screen.getByRole('button', { name: 'Ask for an edit' })
  const request = () => screen.getByLabelText('What should change?')

  // Not `getByRole`: it is slow on a table of 100 cells.
  function cell(track: number, bar: number): HTMLElement {
    // The first table is the grid; the change list may follow it.
    const [grid] = screen.getAllByRole('table')
    const rows = grid.querySelectorAll('tbody tr')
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
    render(<GridPage onScoreChange={vi.fn()} score={score} api={api} />)

    drag(cell(3, 6), cell(2, 4))
    fireEvent.change(request(), { target: { value: '  busier bass  ' } })
    fireEvent.click(send())

    expect(api.requestEdit).toHaveBeenCalledExactlyOnceWith(
      score,
      {
        region: { track_ids: ['track-1', 'track-2'], start_bar: 4, end_bar: 6 },
        text: 'busier bass',
      },
      expect.any(AbortSignal),
    )
    await screen.findByText(abstained.reason!)
    expect(markedCells()).toBe(6)
  })

  it('shows how long the LLM has worked, and cancels the request', async () => {
    vi.useFakeTimers()
    try {
      const api = stubApi()
      let signal: AbortSignal | undefined
      api.requestEdit.mockImplementation(((_score, _request, given) => {
        signal = given
        return new Promise((_resolve, reject) =>
          given?.addEventListener('abort', () => reject(new Error('aborted'))),
        )
      }) as ApiClient['requestEdit'])
      render(<GridPage onScoreChange={vi.fn()} score={score} api={api} />)
      drag(cell(1, 1), cell(1, 2))
      fireEvent.change(request(), { target: { value: 'busier' } })
      fireEvent.click(send())

      act(() => vi.advanceTimersByTime(65_000))
      expect(screen.getByText('1:05')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }))
      await act(async () => {})
      expect(signal?.aborted).toBe(true)
      expect(screen.getByText(/^Request cancelled\./)).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(send()).toBeEnabled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops marking once the mouse button is released', () => {
    render(<GridPage onScoreChange={vi.fn()} score={score} api={stubApi()} />)
    drag(cell(1, 1), cell(1, 2))
    fireEvent.pointerEnter(cell(4, 9), { buttons: 0 })
    expect(markedCells()).toBe(2)
  })

  it('takes the region from the form, with tracks that are apart', async () => {
    const api = stubApi()
    render(<GridPage onScoreChange={vi.fn()} score={score} api={api} />)

    fireEvent.click(screen.getByLabelText('Track 4'))
    fireEvent.click(screen.getByLabelText('Track 1'))
    fireEvent.change(screen.getByLabelText('From bar'), {
      target: { value: '5' },
    })
    expect(screen.getByLabelText('to bar')).toHaveValue('5')
    fireEvent.change(request(), { target: { value: 'thin it out' } })
    fireEvent.click(send())

    expect(api.requestEdit).toHaveBeenCalledExactlyOnceWith(
      score,
      {
        region: { track_ids: ['track-0', 'track-3'], start_bar: 5, end_bar: 5 },
        text: 'thin it out',
      },
      expect.any(AbortSignal),
    )
    await screen.findByText(abstained.reason!)
  })

  it('needs both a region and a request', () => {
    render(<GridPage onScoreChange={vi.fn()} score={score} api={stubApi()} />)
    expect(send()).toBeDisabled()
    fireEvent.change(request(), { target: { value: 'busier' } })
    expect(send()).toBeDisabled()
    drag(cell(1, 1), cell(1, 1))
    expect(send()).toBeEnabled()
    fireEvent.change(request(), { target: { value: '   ' } })
    expect(send()).toBeDisabled()
  })

  it('stops marking at 16 bars × 4 tracks and says so (FR25)', () => {
    render(<GridPage score={score} onScoreChange={vi.fn()} api={stubApi()} />)
    expect(
      screen.getByText(/up to 16 bars × 4 tracks in one request/),
    ).toBeVisible()
    drag(cell(1, 1), cell(5, 20))
    expect(markedCells()).toBe(64)
    expect(screen.getByText(/^Marked: 16 bars × 4 tracks\./)).toBeVisible()
    expect(screen.getByLabelText('Track 5')).toBeDisabled()
    expect(screen.getByLabelText('Track 1')).toBeEnabled()
    fireEvent.change(request(), { target: { value: 'busier' } })
    expect(send()).toBeEnabled()
  })

  function sendRequest() {
    drag(cell(1, 1), cell(1, 1))
    fireEvent.change(request(), { target: { value: 'busier' } })
    fireEvent.click(send())
  }

  const edited = makeScore(20, 5, [])
  const verified: EditResult = {
    outcome: 'verified',
    patch: {
      region: { track_ids: ['track-0'], start_bar: 1, end_bar: 1 },
      added: [],
      removed: ['note-0'],
      changed: [],
    },
    score: edited,
    check: { verdict: 'pass', violations: [] },
    reason: null,
    model: 'mock',
    run_id: 'run-1',
  }

  it.each([
    ['Accept edit', 'Edit accepted.', 1, 'true', 'accepted'],
    ['Reject edit', 'Edit rejected.', 0, 'false', 'rejected'],
  ])(
    'lists a checked edit and offers: %s',
    async (button, message, calls, stillColored, decision) => {
      const onScoreChange = vi.fn()
      const api = stubApi(verified)
      render(<GridPage score={score} onScoreChange={onScoreChange} api={api} />)
      sendRequest()
      expect(screen.getByRole('button', { name: 'Asking…' })).toBeDisabled()
      await screen.findByText('Edit ready: it touches no protected bar')
      expect(screen.getByText('0 added, 1 removed, 0 changed.')).toBeVisible()
      expect(screen.getByLabelText('Changed notes')).toHaveTextContent(
        'RemovedTrack 1C4 (60), bar 1 beat 1, length 4, velocity 100',
      )
      expect(cell(1, 1)).toHaveAttribute('data-changed', 'true')
      // The sketch itself stays as it is; the note is gone only in "After".
      expect(cell(1, 1).querySelector('path')).not.toBeNull()
      const version = (name: string) => screen.getByRole('region', { name })
      expect(version('Before').querySelectorAll('path')).toHaveLength(1)
      expect(version('After').querySelectorAll('path')).toHaveLength(0)
      // Only the edited track, with the next bar for context.
      expect(version('After').querySelectorAll('td')).toHaveLength(2)
      expect(cell(1, 1)).toHaveAccessibleName(/changed by the edit$/)
      expect(cell(2, 1)).toHaveAttribute('data-changed', 'false')
      expect(screen.getByText(/^Green with a dot/)).toBeVisible()
      // Nothing changes before the producer decides.
      expect(onScoreChange).not.toHaveBeenCalled()

      fireEvent.click(screen.getByRole('button', { name: button }))
      expect(screen.getByRole('status')).toHaveTextContent(message)
      expect(cell(1, 1)).toHaveAttribute('data-changed', stillColored)
      expect(onScoreChange.mock.calls).toEqual(calls ? [[edited]] : [])
      expect(api.recordDecision).toHaveBeenCalledExactlyOnceWith(
        'run-1',
        decision,
      )
    },
  )

  it('keeps the decision when the server cannot record it', async () => {
    const onScoreChange = vi.fn()
    const api = stubApi(verified)
    api.recordDecision.mockRejectedValue(new ApiError(503, 'no database'))
    render(<GridPage score={score} onScoreChange={onScoreChange} api={api} />)
    sendRequest()
    fireEvent.click(await screen.findByRole('button', { name: 'Accept edit' }))
    expect(
      await screen.findByText(
        /^Edit accepted\..*The server could not record the decision\.$/,
      ),
    ).toBeVisible()
    expect(onScoreChange).toHaveBeenCalledExactlyOnceWith(edited)
  })

  const press = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }))

  it('sends the chosen model with the request (FR24)', async () => {
    const api = stubApi({ ...verified, model: 'openrouter/b' })
    render(<GridPage score={score} onScoreChange={vi.fn()} api={api} />)
    const picker = await screen.findByLabelText('AI model')
    expect(picker).toHaveValue('gemini/a')
    fireEvent.change(picker, { target: { value: 'openrouter/b' } })
    sendRequest()
    expect(picker).toBeDisabled()
    expect(await screen.findByText(/Written by Claude B\./)).toBeVisible()
    expect(api.requestEdit).toHaveBeenCalledExactlyOnceWith(
      score,
      expect.objectContaining({ model: 'openrouter/b' }),
      expect.any(AbortSignal),
    )
  })

  it('still sends requests when the models cannot be listed', async () => {
    const api = {
      ...stubApi(),
      listModels: vi.fn().mockRejectedValue(new ApiError(500, 'Down')),
    }
    render(<GridPage score={score} onScoreChange={vi.fn()} api={api} />)
    sendRequest()
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(screen.queryByLabelText('AI model')).not.toBeInTheDocument()
    expect(api.requestEdit).toHaveBeenCalledOnce()
  })

  it('plays, pauses, goes on and stops', () => {
    render(<GridPage score={score} onScoreChange={vi.fn()} api={stubApi()} />)
    press('Play sketch')
    expect(player.play.mock.lastCall?.[0]).toHaveLength(1)
    const plays = player.play.mock.calls.length
    press('Pause sketch')
    expect(player.pause).toHaveBeenCalled()
    expect(screen.getByTestId('playhead')).toBeInTheDocument()
    press('Play sketch')
    expect(player.resume).toHaveBeenCalled()
    expect(player.play).toHaveBeenCalledTimes(plays)
    press('Stop sketch')
    expect(player.stop).toHaveBeenCalled()
    expect(screen.queryByTestId('playhead')).not.toBeInTheDocument()
  })

  it('plays only the marked tracks and bars', () => {
    render(<GridPage score={score} onScoreChange={vi.fn()} api={stubApi()} />)
    drag(cell(2, 1), cell(3, 1))
    press('Play marked bars')
    expect(player.play.mock.lastCall?.[0]).toHaveLength(0)
    // Another marking stops the old one.
    drag(cell(1, 1), cell(1, 1))
    expect(screen.queryByTestId('playhead')).not.toBeInTheDocument()
    press('Play marked bars')
    expect(player.play.mock.lastCall?.[0]).toHaveLength(1)
    press('Clear marking')
    expect(markedCells()).toBe(0)
    expect(screen.getByRole('button', { name: 'Play sketch' })).toBeVisible()
  })

  it('plays an edit before and after, one at a time (FR21)', async () => {
    render(
      <GridPage
        score={score}
        onScoreChange={vi.fn()}
        api={stubApi(verified)}
      />,
    )
    sendRequest()
    fireEvent.click(await screen.findByRole('button', { name: 'Play before' }))
    expect(player.play.mock.lastCall?.[0]).toHaveLength(1)
    const inside = (name: string) =>
      screen
        .getByRole('region', { name })
        .contains(screen.getByTestId('playhead'))
    expect(inside('Before')).toBe(true)
    press('Play after')
    expect(inside('After')).toBe(true)
    // The edit removes the only note.
    expect(player.play.mock.lastCall?.[0]).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Play before' })).toBeVisible()
    act(() => player.play.mock.lastCall?.[1]())
    expect(screen.getByRole('button', { name: 'Play after' })).toBeVisible()
  })

  it('says why playback failed', async () => {
    player.play.mockRejectedValueOnce(new Error('No audio device'))
    render(<GridPage score={score} onScoreChange={vi.fn()} api={stubApi()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Play sketch' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Playback failed: No audio device',
    )
  })

  it('downloads the current sketch as a .mid file', async () => {
    const api = stubApi()
    const createObjectURL = vi.fn(() => 'blob:sketch')
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }),
    )
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    render(<GridPage score={score} onScoreChange={vi.fn()} api={api} />)
    fireEvent.click(screen.getByRole('button', { name: 'Export .mid' }))
    await vi.waitFor(() => expect(click).toHaveBeenCalledOnce())
    expect(api.exportMidi).toHaveBeenCalledExactlyOnceWith(score)
    click.mockRestore()
    vi.unstubAllGlobals()
  })

  it('says why an export failed', async () => {
    const exportMidi = vi.fn().mockRejectedValue(new ApiError(422, 'Bad event'))
    render(
      <GridPage
        score={score}
        onScoreChange={vi.fn()}
        api={{ ...stubApi(), exportMidi }}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Export .mid' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The export failed: Bad event',
    )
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
    render(<GridPage onScoreChange={vi.fn()} score={score} api={api} />)
    sendRequest()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Nothing was changed')
    expect(alert).toHaveTextContent(`Bar 2: ${violation.reason}`)
  })

  it('shows why the server refused, and allows another try', async () => {
    const requestEdit = vi.fn().mockRejectedValue(new ApiError(422, 'Too big'))
    render(
      <GridPage
        onScoreChange={vi.fn()}
        score={score}
        api={{ ...stubApi(), requestEdit }}
      />,
    )
    sendRequest()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The request failed: Too big',
    )
    expect(send()).toBeEnabled()
  })
})
