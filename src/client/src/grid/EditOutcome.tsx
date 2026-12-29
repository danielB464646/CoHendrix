import type { EditResult, Score } from '../api/types'
import PlayButton from '../audio/PlayButton'
import type { Playback } from '../audio/usePlayback'
import type { BarsByTrack } from './bars'
import { listChanges } from './changes'
import './EditOutcome.css'
import Playhead from './Playhead'
import type { RegionDraft } from './region'
import TrackBarGrid from './TrackBarGrid'

interface EditOutcomeProps {
  /** The sketch the edit was asked for. */
  score: Score
  result: EditResult
  /** Which LLM wrote the edit. */
  modelName: string | null
  /** The bars the edit changes. */
  changed: BarsByTrack | null
  playback: Playback
  onAccept: (edited: Score) => void
  onReject: () => void
}

// What came back for a request: a checked patch to accept or reject as a whole
// (FR5), or why nothing changed (FR17).
export default function EditOutcome({
  score,
  result,
  changed,
  modelName,
  playback,
  onAccept,
  onReject,
}: EditOutcomeProps) {
  const { patch, check, reason, score: edited } = result
  if (result.outcome === 'verified' && patch && edited) {
    const region: RegionDraft = {
      trackIds: patch.region.track_ids,
      startBar: patch.region.start_bar,
      endBar: patch.region.end_bar,
    }
    // One more bar on each side, to see the edit in place. It is not played.
    const part: RegionDraft = {
      ...region,
      startBar: Math.max(1, region.startBar - 1),
      endBar: Math.min(score.bar_count, region.endBar + 1),
    }
    const versions = [
      { id: 'before', title: 'Before', shown: score, other: edited },
      { id: 'after', title: 'After', shown: edited, other: score },
    ] as const
    return (
      <section aria-labelledby="outcome-heading">
        <div role="status">
          <h3 id="outcome-heading">Edit ready: it touches no protected bar</h3>
          <p>
            {patch.added.length} added, {patch.removed.length} removed,{' '}
            {patch.changed.length} changed.
          </p>
          {modelName && <p>Written by {modelName}.</p>}
        </div>
        {versions.map(({ id, title, shown, other }) => (
          <div key={id} className="version">
            <div className="outcome-actions">
              <PlayButton
                id={id}
                what={id}
                score={shown}
                selection={region}
                playback={playback}
              />
              <h4>{title}</h4>
            </div>
            <TrackBarGrid
              label={title}
              score={shown}
              scaleWith={other}
              part={part}
              region={region}
              changed={changed}
            >
              {playback.active?.id === id && (
                <Playhead getPosition={playback.getPosition} />
              )}
            </TrackBarGrid>
          </div>
        ))}
        <details>
          <summary>List of changed notes</summary>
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
        </details>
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
