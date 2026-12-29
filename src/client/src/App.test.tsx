import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import type { ApiClient } from './api/client'
import { drumsScore } from './test-scores'

const api: ApiClient = {
  mode: 'server',
  getHealth: vi.fn(),
  uploadSketch: vi.fn(async () => drumsScore),
  requestEdit: vi.fn(),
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
  })
})
