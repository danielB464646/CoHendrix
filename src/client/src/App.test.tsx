import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import type { ApiClient } from './api/client'
import { drumsScore } from './test-scores'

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
