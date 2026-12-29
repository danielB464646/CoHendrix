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

/** The rectangle between two cells, whichever corner the drag started from. */
export function regionBetween(
  from: GridCell,
  to: GridCell,
  tracks: Score['tracks'],
): RegionDraft {
  return {
    trackIds: tracks
      .slice(Math.min(from.row, to.row), Math.max(from.row, to.row) + 1)
      .map((track) => track.id),
    startBar: Math.min(from.bar, to.bar),
    endBar: Math.max(from.bar, to.bar),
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

/** Why the region is too large for one request, or `null` when it fits. */
export function regionTooLarge(draft: RegionDraft): string | null {
  const bars = draft.endBar - draft.startBar + 1
  if (bars <= MAX_REGION_BARS && draft.trackIds.length <= MAX_REGION_TRACKS) {
    return null
  }
  return (
    `This region is ${bars} bars × ${draft.trackIds.length} tracks. ` +
    `One request can change at most ${MAX_REGION_BARS} bars × ${MAX_REGION_TRACKS} tracks.`
  )
}

/** The region in the shape the server expects, or `null` if it is not valid. */
export function toLockedRegion(draft: RegionDraft): LockedRegion | null {
  const [first, ...rest] = draft.trackIds
  if (first === undefined || regionTooLarge(draft)) return null
  return {
    track_ids: [first, ...rest],
    start_bar: draft.startBar,
    end_bar: draft.endBar,
  }
}
