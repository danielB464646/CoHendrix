import { useMemo, useRef, type ReactNode } from 'react'
import type { Score } from '../api/types'
import { barsWithNotes, type BarsByTrack } from './bars'
import CellNotes from './CellNotes'
import { notePaths } from './notes'
import {
  emptyRegion,
  isInRegion,
  regionBetween,
  type GridCell,
  type RegionDraft,
} from './region'
import './TrackBarGrid.css'

interface TrackBarGridProps {
  score: Score
  /** The region to mark. Nothing is marked while it has no tracks. */
  region?: RegionDraft
  /** The bars the latest edit changes. */
  changed?: BarsByTrack | null
  /** Called as the producer drags over cells. Without it the grid is read-only. */
  onRegionChange?: (region: RegionDraft) => void
  /** Drawn over the tracks, such as the playhead. */
  children?: ReactNode
}

// Track × bar grid (S1-17): a row per track, a column per bar, and a filled
// cell where the track has notes in that bar, with the notes drawn inside. The
// notes are for looking only: this is not a piano roll editor (challenge T6).
// Dragging marks the region a request may change (FR2); RequestForm offers the
// same choice to the keyboard.
export default function TrackBarGrid({
  score,
  region = emptyRegion,
  changed = null,
  onRegionChange,
  children,
}: TrackBarGridProps) {
  const dragStart = useRef<GridCell | null>(null)
  const filled = useMemo(() => barsWithNotes(score), [score])
  const drawings = useMemo(() => notePaths(score), [score])
  const bars = Array.from({ length: score.bar_count }, (_, index) => index)

  return (
    <div className="grid-scroll" role="region" aria-label="Grid" tabIndex={0}>
      <table
        className="track-bar-grid"
        data-region={region.trackIds.length > 0}
        data-selectable={onRegionChange !== undefined}
      >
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
          {score.tracks.map((track, row) => {
            const trackBars = filled.get(track.id)
            const trackDrawings = drawings.get(track.id)
            return (
              <tr key={track.id} data-drum={track.is_drum}>
                <th scope="row">
                  {track.name || track.id}
                  {track.is_drum && <span className="drum-badge">Drums</span>}
                </th>
                {bars.map((bar) => {
                  const hasNotes = trackBars?.has(bar) ?? false
                  const drawing = trackDrawings?.get(bar)
                  const isChanged = changed?.get(track.id)?.has(bar) ?? false
                  const selected = isInRegion(region, track.id, bar + 1)
                  const cell = { row, bar: bar + 1 }
                  return (
                    <td
                      key={bar}
                      data-notes={hasNotes}
                      data-selected={selected}
                      data-changed={isChanged}
                      aria-label={`Bar ${bar + 1}: ${hasNotes ? 'notes' : 'empty'}${selected ? ', may change' : ''}${isChanged ? ', changed by the edit' : ''}`}
                      onPointerDown={(event) => {
                        if (!onRegionChange || event.button !== 0) return
                        event.preventDefault() // no text selection while dragging
                        dragStart.current = cell
                        onRegionChange(regionBetween(cell, cell, score.tracks))
                      }}
                      onPointerEnter={(event) => {
                        if (event.buttons !== 1) dragStart.current = null
                        if (!onRegionChange || !dragStart.current) return
                        onRegionChange(
                          regionBetween(dragStart.current, cell, score.tracks),
                        )
                      }}
                    >
                      {drawing && <CellNotes path={drawing} />}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      {children}
    </div>
  )
}
