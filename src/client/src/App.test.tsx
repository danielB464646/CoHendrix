import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import type { ApiClient } from './api/client'
import type { EditResult } from './api/types'
import { drumsScore } from './test-scores'

const player = vi.hoisted(() => ({
  play: vi.fn(async () => {}),
  stop: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  elapsed: vi.fn(() => 0),
}))
vi.mock('./audio/player', () => ({ createPlayer: () => player }))

const api: ApiClient = {
  mode: 'server',
  getHealth: vi.fn(),
  uploadSketch: vi.fn(async () => ({ score: drumsScore, notice: null })),
  listModels: vi.fn(async () => ({ default: '', models: [] })),
  estimateKey: vi.fn(async () => ({ clear: false, keys: [] })),
  requestEdit: vi.fn(),
  recordDecision: vi.fn(),
  exportMidi: vi.fn(),
}

describe('App', () => {
  it('shows the product name', () => {
    render(<App api={api} />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'CoHendrix' }),
    ).toBeInTheDocument()
  })

  it('opens on the upload page and switches to the grid', () => {
    render(<App api={api} />)
    expect(
      screen.getByRole('heading', { name: 'Upload a sketch' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Grid' }))

    expect(
      screen.getByRole('heading', { name: 'Track × bar grid' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Grid' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('opens the grid with the Score from an upload', async () => {
    render(<App api={api} />)

    fireEvent.change(screen.getByLabelText('MIDI file (.mid)'), {
      target: { files: [new File(['MThd'], 'sketch.mid')] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Upload sketch' }))

    expect(
      await screen.findByRole('heading', { name: 'Track × bar grid' }),
    ).toBeInTheDocument()
    expect(screen.getByText('2 tracks, 1 bar in 4/4.')).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.queryByText(/no end in the file/)).not.toBeInTheDocument()
  })

  it('says above the grid what the importer repaired', async () => {
    const notice = '1 note has no end in the file.'
    const uploadSketch = vi.fn(async () => ({ score: drumsScore, notice }))
    render(<App api={{ ...api, uploadSketch }} />)

    fireEvent.change(screen.getByLabelText('MIDI file (.mid)'), {
      target: { files: [new File(['MThd'], 'sketch.mid')] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Upload sketch' }))

    expect(await screen.findByText(notice)).toBeInTheDocument()
  })
})

describe('App: switching pages during an edit', () => {
  const track = drumsScore.tracks[0].id
  const verified: EditResult = {
    outcome: 'verified',
    patch: {
      region: { track_ids: [track], start_bar: 1, end_bar: 1 },
      added: [],
      removed: [],
      changed: [],
    },
    score: drumsScore,
    check: { verdict: 'pass', violations: [] },
    reason: null,
    model: 'mock',
    run_id: 'run-1',
  }
  const ready = 'Edit ready: it touches no protected bar'

  async function upload() {
    fireEvent.change(screen.getByLabelText('MIDI file (.mid)'), {
      target: { files: [new File(['MThd'], 'sketch.mid')] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Upload sketch' }))
    await screen.findByRole('heading', { name: 'Track × bar grid' })
  }

  const show = (page: string) =>
    fireEvent.click(screen.getByRole('button', { name: page }))

  /** Uploads a sketch and asks for an edit that the test answers later. */
  async function ask() {
    let answer: (result: EditResult) => void = () => {}
    let signal: AbortSignal | undefined
    const recordDecision = vi.fn(async () => {})
    const requestEdit: ApiClient['requestEdit'] = (_score, _request, given) => {
      signal = given
      return new Promise((resolve) => (answer = resolve))
    }
    render(<App api={{ ...api, requestEdit, recordDecision }} />)
    await upload()
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    fireEvent.change(screen.getByLabelText('What should change?'), {
      target: { value: 'busier' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ask for an edit' }))
    return {
      answer: () => act(async () => answer(verified)),
      aborted: () => signal?.aborted,
      recordDecision,
    }
  }

  it('keeps a running request, and shows an answer that came meanwhile', async () => {
    const { answer, aborted } = await ask()

    show('Upload')
    expect(screen.getByText(/^Asking the LLM/)).not.toBeVisible()
    show('Grid')
    expect(screen.getByText(/^Asking the LLM/)).toBeVisible()
    expect(screen.getByLabelText('What should change?')).toHaveValue('busier')
    expect(screen.getByText(/^Marked: 1 bar × 1 track/)).toBeVisible()
    expect(aborted()).toBe(false)

    show('Upload')
    await answer()
    show('Grid')
    expect(screen.getByText(ready)).toBeVisible()
  })

  it('keeps an edit that waits for a decision', async () => {
    const { answer, recordDecision } = await ask()
    await answer()

    show('Upload')
    show('Grid')
    expect(screen.getByText(ready)).toBeVisible()
    expect(recordDecision).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Accept edit' }))
    expect(recordDecision).toHaveBeenCalledExactlyOnceWith('run-1', 'accepted')
  })

  it('cancels a running request when a new sketch is uploaded', async () => {
    const { answer, aborted, recordDecision } = await ask()

    show('Upload')
    await upload()
    await waitFor(() => expect(aborted()).toBe(true))
    await answer()

    expect(screen.queryByText(ready)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Asking the LLM/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('What should change?')).toHaveValue('')
    expect(recordDecision).not.toHaveBeenCalled()
  })

  it('rejects a waiting edit when a new sketch is uploaded', async () => {
    const { answer, recordDecision } = await ask()
    await answer()

    show('Upload')
    await upload()

    expect(screen.queryByText(ready)).not.toBeInTheDocument()
    expect(recordDecision).toHaveBeenCalledExactlyOnceWith('run-1', 'rejected')
  })

  it('does not reject an edit again that was already accepted', async () => {
    const { answer, recordDecision } = await ask()
    await answer()
    fireEvent.click(screen.getByRole('button', { name: 'Accept edit' }))

    show('Upload')
    await upload()

    expect(recordDecision).toHaveBeenCalledExactlyOnceWith('run-1', 'accepted')
  })

  it('stops the playback when the grid is left', async () => {
    render(<App api={api} />)
    await upload()
    fireEvent.click(screen.getByRole('button', { name: /^Play/ }))
    player.stop.mockClear()

    show('Upload')

    expect(player.stop).toHaveBeenCalled()
  })
})
