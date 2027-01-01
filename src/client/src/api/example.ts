import { ApiError, type ApiClient } from './client'
import type { Score } from './types'

/** Every Standard MIDI File starts with these four bytes. */
const MIDI_HEADER = 'MThd'

/**
 * Stands in for the server (`POST /sketches`, S1-06) when none is running.
 * A file that does not start like a MIDI file is rejected the way the server
 * will reject it (FR25); any other file returns an example Score from the
 * shared contract fixtures.
 */
export function createExampleApiClient(): ApiClient {
  return {
    mode: 'example',
    getHealth: async () => ({ status: 'ok', version: 'example' }),
    uploadSketch: async (file) => {
      if ((await readHeader(file)) !== MIDI_HEADER) {
        throw new ApiError(422, 'Not a valid MIDI file.')
      }
      // Loaded on demand, so the example stays out of the main bundle.
      const { default: score } =
        await import('../../../../tests/fixtures/contracts/score-drums.json')
      return { score: score as Score, notice: null }
    },
    listModels: async () => ({ default: '', models: [] }),
    estimateKey: async () => {
      throw new ApiError(501, 'Example mode cannot estimate the key.')
    },
    requestEdit: async () => {
      throw new ApiError(501, 'Example mode cannot ask the LLM for an edit.')
    },
    recordDecision: async () => {},
    exportMidi: async () => {
      throw new ApiError(501, 'Example mode cannot export a MIDI file.')
    },
  }
}

async function readHeader(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  return String.fromCharCode(...bytes)
}
