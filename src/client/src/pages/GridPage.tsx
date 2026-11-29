import type { Score } from '../api/types'

interface GridPageProps {
  /** The uploaded Score, or `null` before a sketch is uploaded. */
  score: Score | null
}

// Placeholder. The track × bar grid comes in S1-17 (#20).
export default function GridPage({ score }: GridPageProps) {
  return (
    <section aria-labelledby="grid-heading">
      <h2 id="grid-heading">Track × bar grid</h2>
      {score ? (
        <p>
          {score.tracks.length} tracks, {score.bar_count} bars.
        </p>
      ) : (
        <p>No sketch uploaded yet.</p>
      )}
    </section>
  )
}
