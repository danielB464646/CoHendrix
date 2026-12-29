import { useState } from 'react'
import type { ApiClient } from '../api/client'
import { describeError } from '../api/errors'
import type { Score } from '../api/types'

interface ExportButtonProps {
  score: Score
  api: Pick<ApiClient, 'exportMidi'>
}

// Downloads the sketch with every accepted edit as a `.mid` file (FR20).
export default function ExportButton({ score, api }: ExportButtonProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleExport() {
    setBusy(true)
    setError(null)
    try {
      download(await api.exportMidi(score), 'cohendrix-sketch.mid')
    } catch (caught) {
      setError(describeError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <p>
        <button type="button" onClick={handleExport} disabled={busy}>
          Export .mid
        </button>
      </p>
      {error && <p role="alert">The export failed: {error}</p>}
    </>
  )
}

function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Later, because some browsers read the URL only after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
