import type { Score } from '../api/types'
import TrackBarGrid from '../grid/TrackBarGrid'

interface GridPageProps {
  /** The uploaded Score, or `null` before a sketch is uploaded. */
  score: Score | null
}

export default function GridPage({ score }: GridPageProps) {
  return (
    <section aria-labelledby="grid-heading">
      <h2 id="grid-heading">Track × bar grid</h2>
      {score ? (
        <>
          <p>{summarise(score)}</p>
          <TrackBarGrid score={score} />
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
