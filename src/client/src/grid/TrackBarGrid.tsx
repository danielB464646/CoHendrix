import { useMemo } from 'react'
import type { Score } from '../api/types'
import { barsWithNotes } from './bars'
import './TrackBarGrid.css'

interface TrackBarGridProps {
  score: Score
}

// Track × bar grid (S1-17): a row per track, a column per bar, and a filled
// cell where the track has notes in that bar. Not a piano roll (challenge T6);
// region selection comes in Sprint 2.
export default function TrackBarGrid({ score }: TrackBarGridProps) {
  const filled = useMemo(() => barsWithNotes(score), [score])
  const bars = Array.from({ length: score.bar_count }, (_, index) => index)

  return (
    <div className="grid-scroll" role="region" aria-label="Grid" tabIndex={0}>
      <table className="track-bar-grid">
        <caption>
          Tracks by bars. A filled cell means the track has notes in that bar.
        </caption>
        <thead>
          <tr>
            <th scope="col">Track</th>
            {bars.map((bar) => (
              <th key={bar} scope="col">
                {bar + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {score.tracks.map((track) => {
            const trackBars = filled.get(track.id)
            return (
              <tr key={track.id} data-drum={track.is_drum}>
                <th scope="row">
                  {track.name || track.id}
                  {track.is_drum && <span className="drum-badge">Drums</span>}
                </th>
                {bars.map((bar) => {
                  const hasNotes = trackBars?.has(bar) ?? false
                  return (
                    <td
                      key={bar}
                      data-notes={hasNotes}
                      aria-label={`Bar ${bar + 1}: ${hasNotes ? 'notes' : 'empty'}`}
                    />
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
