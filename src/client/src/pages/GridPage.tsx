import { useState } from 'react'
import type { EditRequest, Score } from '../api/types'
import { emptyRegion } from '../grid/region'
import RequestForm from '../grid/RequestForm'
import TrackBarGrid from '../grid/TrackBarGrid'

interface GridPageProps {
  /** The uploaded Score, or `null` before a sketch is uploaded. */
  score: Score | null
  /** Called when the producer asks for an edit. */
  onRequest?: (request: EditRequest) => void
}

export default function GridPage({ score, onRequest }: GridPageProps) {
  const [region, setRegion] = useState(emptyRegion)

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
            onRequest={onRequest}
          />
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
