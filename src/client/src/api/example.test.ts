import { describe, expect, it } from 'vitest'
import { ApiError } from './client'
import { createExampleApiClient } from './example'
import { createAppApiClient } from './index'

describe('createExampleApiClient', () => {
  it('returns the example Score for a MIDI file', async () => {
    const file = new File(['MThd\0\0\0\x06'], 'sketch.mid')
    const { score } = await createExampleApiClient().uploadSketch(file)
    expect(score.tracks.length).toBeGreaterThan(0)
    expect(score.bar_count).toBeGreaterThan(0)
  })

  it('rejects a file that is not MIDI, like the server will', async () => {
    const file = new File(['hello'], 'notes.txt')
    const error = await createExampleApiClient()
      .uploadSketch(file)
      .catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 422,
      detail: 'Not a valid MIDI file.',
    })
  })
})

describe('createAppApiClient', () => {
  it('uses the example client only when asked to', () => {
    expect(createAppApiClient({ VITE_EXAMPLE_SCORE: 'true' }).mode).toBe(
      'example',
    )
    expect(createAppApiClient({}).mode).toBe('server')
  })
})
