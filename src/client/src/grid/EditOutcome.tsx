import type { EditResult, Score } from '../api/types'
import PlayButton from '../audio/PlayButton'
import type { Playback } from '../audio/usePlayback'
import { listChanges } from './changes'
import './EditOutcome.css'

interface EditOutcomeProps {
  /** The sketch the edit was asked for. */
  score: Score
  result: EditResult
  playback: Playback
  onAccept: (edited: Score) => void
  onReject: () => void
}

// What came back for a request: a checked patch to accept or reject as a whole
// (FR5), or why nothing changed (FR17).
export default function EditOutcome({
  score,
  result,
  playback,
  onAccept,
  onReject,
}: EditOutcomeProps) {
  const { patch, check, reason, score: edited } = result
  if (result.outcome === 'verified' && patch && edited) {
    // One more bar on each side, to hear the edit in context (FR21).
    const bars = {
      startBar: Math.max(1, patch.region.start_bar - 1),
      endBar: Math.min(score.bar_count, patch.region.end_bar + 1),
    }
    return (
      <section aria-labelledby="outcome-heading">
        <div role="status">
          <h3 id="outcome-heading">Edit ready: it touches no protected bar</h3>
          <p>
            {patch.added.length} added, {patch.removed.length} removed,{' '}
            {patch.changed.length} changed.
          </p>
        </div>
        <p className="outcome-actions">
          <PlayButton
            label="Play before"
            score={score}
            bars={bars}
            playback={playback}
          />
          <PlayButton
            label="Play after"
            score={edited}
            bars={bars}
            playback={playback}
          />
          <span>
            Bars {bars.startBar}–{bars.endBar}, all tracks
          </span>
        </p>
        <div className="change-list">
          <table aria-label="Changed notes">
            <thead>
              <tr>
                <th scope="col">Change</th>
                <th scope="col">Track</th>
                <th scope="col">Before</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {listChanges(score, patch).map((change) => (
                <tr key={change.key}>
                  <td>{change.kind}</td>
                  <td>{change.track}</td>
                  <td>{change.before ?? '–'}</td>
                  <td>{change.after ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="outcome-actions">
          <button type="button" onClick={() => onAccept(edited)}>
            Accept edit
          </button>
          <button type="button" onClick={onReject}>
            Reject edit
          </button>
        </p>
      </section>
    )
  }
  const violations = check?.violations ?? []
  return (
    <section aria-labelledby="outcome-heading" role="alert">
      <h3 id="outcome-heading">Nothing was changed</h3>
      <p>{reason}</p>
      {violations.length > 0 && (
        <ul>
          {violations.map((violation, index) => (
            <li key={index}>
              {violation.bar !== null && <strong>Bar {violation.bar}: </strong>}
              {violation.reason}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
