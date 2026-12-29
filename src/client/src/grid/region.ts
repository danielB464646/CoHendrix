import type { LockedRegion, Score } from '../api/types'

// The region one request may change (FR2): whole tracks × a run of bars. Bars
// count from 1, as in the LockedRegion contract. A draft may have no tracks yet.

/** Largest region of one request (NFR4, FR25). */
export const MAX_REGION_BARS = 16
export const MAX_REGION_TRACKS = 4

export interface RegionDraft {
  trackIds: string[]
  startBar: number
  endBar: number
}

/** A grid cell: a track's row index and a bar number counting from 1. */
export interface GridCell {
  row: number
  bar: number
}

export const emptyRegion: RegionDraft = {
  trackIds: [],
  startBar: 1,
  endBar: 1,
}

/**
 * The rectangle from the cell where the drag started to the one it reached, in
 * any direction. It stops growing at the largest region of one request.
 */
export function regionBetween(
  from: GridCell,
  to: GridCell,
  tracks: Score['tracks'],
): RegionDraft {
  const row = within(to.row, from.row, MAX_REGION_TRACKS)
  const bar = within(to.bar, from.bar, MAX_REGION_BARS)
  return {
    trackIds: tracks
      .slice(Math.min(from.row, row), Math.max(from.row, row) + 1)
      .map((track) => track.id),
    startBar: Math.min(from.bar, bar),
    endBar: Math.max(from.bar, bar),
  }
}

export function isInRegion(
  draft: RegionDraft,
  trackId: string,
  bar: number,
): boolean {
  return (
    draft.trackIds.includes(trackId) &&
    bar >= draft.startBar &&
    bar <= draft.endBar
  )
}

/** Moves the first bar, and the last bar with it when it has to follow. */
export function withStartBar(draft: RegionDraft, startBar: number) {
  const endBar = Math.max(startBar, draft.endBar)
  return {
    ...draft,
    startBar,
    endBar: within(endBar, startBar, MAX_REGION_BARS),
  }
}

/** Moves the last bar, and the first bar with it when it has to follow. */
export function withEndBar(draft: RegionDraft, endBar: number) {
  const startBar = Math.min(endBar, draft.startBar)
  return {
    ...draft,
    startBar: within(startBar, endBar, MAX_REGION_BARS),
    endBar,
  }
}

/** The value closest to `value` in a run of `size` that starts at `anchor`. */
function within(value: number, anchor: number, size: number): number {
  return Math.min(Math.max(value, anchor - size + 1), anchor + size - 1)
}

/** The region in the shape the server expects, or `null` if it is not valid. */
export function toLockedRegion(draft: RegionDraft): LockedRegion | null {
  const [first, ...rest] = draft.trackIds
  const bars = draft.endBar - draft.startBar + 1
  if (first === undefined) return null
  if (bars > MAX_REGION_BARS || draft.trackIds.length > MAX_REGION_TRACKS) {
    return null
  }
  return {
    track_ids: [first, ...rest],
    start_bar: draft.startBar,
    end_bar: draft.endBar,
  }
}
