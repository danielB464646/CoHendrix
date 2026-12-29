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
  /** Read before the rows; also tells grids on one page apart. */
  label?: string
  /** Show only this part of the sketch. */
  part?: RegionDraft
  /** Another version of the sketch, to draw both on the same pitch scale. */
  scaleWith?: Score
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
  label = 'Grid',
  part,
  scaleWith,
  region = emptyRegion,
  changed = null,
  onRegionChange,
  children,
}: TrackBarGridProps) {
  const dragStart = useRef<GridCell | null>(null)
  const filled = useMemo(() => barsWithNotes(score), [score])
  const drawings = useMemo(
    () => notePaths(score, scaleWith),
    [score, scaleWith],
  )
  const { startBar, endBar } = part ?? { startBar: 1, endBar: score.bar_count }
  const bars = Array.from(
    { length: endBar - startBar + 1 },
    (_, index) => startBar - 1 + index,
  )
  const tracks = score.tracks.filter(
    (track) => !part || part.trackIds.includes(track.id),
  )

  return (
    <div className="grid-scroll" role="region" aria-label={label} tabIndex={0}>
      <table
        className="track-bar-grid"
        data-region={region.trackIds.length > 0}
        data-selectable={onRegionChange !== undefined}
      >
        {!part && (
          <caption>
            Tracks by bars. A filled cell means the track has notes in that bar.
          </caption>
        )}
        <thead>
          <tr>
            <th scope="col">Track</th>
            {bars.map((bar) => (
              <th key={bar} scope="col" data-bar={bar + 1}>
                {bar + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tracks.map((track, row) => {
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
                        onRegionChange(regionBetween(cell, cell, tracks))
                      }}
                      onPointerEnter={(event) => {
                        if (event.buttons !== 1) dragStart.current = null
                        if (!onRegionChange || !dragStart.current) return
                        onRegionChange(
                          regionBetween(dragStart.current, cell, tracks),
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
