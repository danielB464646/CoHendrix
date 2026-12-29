import { useState } from 'react'
import type { ApiClient } from '../api/client'
import { describeError } from '../api/errors'
import type { EditRequest, EditResult, Score } from '../api/types'
import EditOutcome from '../grid/EditOutcome'
import { emptyRegion } from '../grid/region'
import RequestForm from '../grid/RequestForm'
import TrackBarGrid from '../grid/TrackBarGrid'

interface GridPageProps {
  /** The uploaded Score, or `null` before a sketch is uploaded. */
  score: Score | null
  api: Pick<ApiClient, 'requestEdit'>
}

type Status =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'done'; result: EditResult }
  | { kind: 'error'; message: string }

export default function GridPage({ score, api }: GridPageProps) {
  const [region, setRegion] = useState(emptyRegion)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  async function handleRequest(request: EditRequest) {
    if (!score) return
    setStatus({ kind: 'asking' })
    try {
      const result = await api.requestEdit(score, request)
      setStatus({ kind: 'done', result })
    } catch (error) {
      setStatus({ kind: 'error', message: describeError(error) })
    }
  }

  return (
    <section aria-labelledby="grid-heading">
      <h2 id="grid-heading">Track × bar grid</h2>
      {score ? (
        <>
          <p>{summarise(score)}</p>
          <p>
            Drag over the bars that may change. Everything else is protected.
          </p>
          <TrackBarGrid
            score={score}
            region={region}
            onRegionChange={setRegion}
          />
          <RequestForm
            score={score}
            region={region}
            onRegionChange={setRegion}
            onRequest={handleRequest}
            busy={status.kind === 'asking'}
          />
          {status.kind === 'asking' && (
            <p role="status">Asking the LLM. This can take up to a minute.</p>
          )}
          {status.kind === 'done' && <EditOutcome result={status.result} />}
          {status.kind === 'error' && (
            <p role="alert">The request failed: {status.message}</p>
          )}
        </>
      ) : (
        <p>No sketch uploaded yet. Upload a MIDI sketch to see its grid.</p>
      )}
    </section>
  )
}

function summarise(score: Score): string {
  const { numerator, denominator } = score.time_signature
  return `${count(score.tracks.length, 'track')}, ${count(score.bar_count, 'bar')} in ${numerator}/${denominator}.`
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}
