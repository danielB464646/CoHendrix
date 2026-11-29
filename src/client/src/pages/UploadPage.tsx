import { useState, type FormEvent } from 'react'
import { ApiError, type ApiClient } from '../api/client'
import { ApiConfigError } from '../api/config'
import type { Score } from '../api/types'

interface UploadPageProps {
  api: Pick<ApiClient, 'mode' | 'uploadSketch'>
  /** Called with the Score the server returned for the uploaded sketch. */
  onScoreLoaded: (score: Score) => void
}

type Status =
  { kind: 'idle' } | { kind: 'uploading' } | { kind: 'error'; message: string }

// The producer chooses a .mid file and uploads it to POST /sketches (S1-16).
export default function UploadPage({ api, onScoreLoaded }: UploadPageProps) {
  const [file, setFile] = useState<File | null>(null)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const uploading = status.kind === 'uploading'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    setStatus({ kind: 'uploading' })
    try {
      const score = await api.uploadSketch(file)
      setStatus({ kind: 'idle' })
      onScoreLoaded(score)
    } catch (error) {
      setStatus({ kind: 'error', message: describeError(error) })
    }
  }

  return (
    <section aria-labelledby="upload-heading">
      <h2 id="upload-heading">Upload a sketch</h2>
      <p>Choose a MIDI sketch exported from your DAW.</p>
      {api.mode === 'example' && (
        <p>
          <strong>Example mode:</strong> no server is called. A MIDI file
          returns an example Score; any other file is rejected.
        </p>
      )}
      <form onSubmit={handleSubmit}>
        <label htmlFor="sketch-file">MIDI file (.mid)</label>{' '}
        <input
          id="sketch-file"
          type="file"
          accept=".mid,.midi,audio/midi"
          disabled={uploading}
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null)
            setStatus({ kind: 'idle' })
          }}
        />{' '}
        <button type="submit" disabled={!file || uploading}>
          {uploading ? 'Uploading…' : 'Upload sketch'}
        </button>
      </form>
      {status.kind === 'error' && (
        <p role="alert">The sketch was not accepted: {status.message}</p>
      )}
    </section>
  )
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail ?? `the server answered with status ${error.status}.`
  }
  if (error instanceof ApiConfigError) return error.message
  return 'the server could not be reached. Check that it is running and try again.'
}
