import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, type ApiClient } from '../api/client'
import { drumsScore } from '../test-scores'
import UploadPage from './UploadPage'

const sketch = new File(['MThd'], 'sketch.mid', { type: 'audio/midi' })

function renderPage(
  uploadSketch: ApiClient['uploadSketch'],
  mode: ApiClient['mode'] = 'server',
) {
  const onScoreLoaded = vi.fn()
  render(
    <UploadPage api={{ mode, uploadSketch }} onScoreLoaded={onScoreLoaded} />,
  )
  return { onScoreLoaded }
}

function chooseAndUpload(file: File) {
  fireEvent.change(screen.getByLabelText('MIDI file (.mid)'), {
    target: { files: [file] },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Upload sketch' }))
}

describe('UploadPage', () => {
  it('shows the upload heading and waits for a file', () => {
    renderPage(vi.fn())
    expect(
      screen.getByRole('heading', { level: 2, name: 'Upload a sketch' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload sketch' })).toBeDisabled()
  })

  it('uploads the chosen file and passes on the returned Score', async () => {
    const uploadSketch = vi.fn(async () => drumsScore)
    const { onScoreLoaded } = renderPage(uploadSketch)

    chooseAndUpload(sketch)

    await vi.waitFor(() =>
      expect(onScoreLoaded).toHaveBeenCalledWith(drumsScore),
    )
    expect(uploadSketch).toHaveBeenCalledWith(sketch)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the reason the server gives for a rejection', async () => {
    const { onScoreLoaded } = renderPage(async () => {
      throw new ApiError(422, 'Time-signature changes are not supported.')
    })

    chooseAndUpload(sketch)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The sketch was not accepted: Time-signature changes are not supported.',
    )
    expect(onScoreLoaded).not.toHaveBeenCalled()
  })

  it('says so when the server cannot be reached', async () => {
    renderPage(async () => {
      throw new TypeError('Failed to fetch')
    })

    chooseAndUpload(sketch)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'the server could not be reached',
    )
  })

  it('marks example mode', () => {
    renderPage(vi.fn(), 'example')
    expect(screen.getByText('Example mode:')).toBeInTheDocument()
  })
})
