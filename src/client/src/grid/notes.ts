import type { Score } from '../api/types'

/** Each cell's drawing area; the browser stretches it to the cell. */
export const CELL_WIDTH = 100
export const CELL_HEIGHT = 100

/** Fewest semitones a row spans, so a one-note track is not one thick block. */
const SMALLEST_RANGE = 12

/**
 * For each track ID, an SVG path per zero-based bar: one box per note, placed
 * by time from left to right and by pitch from bottom to top. The pitch scale
 * is the track's own range, also counting the notes of `scaleWith`, so two
 * versions of a sketch line up. One path per cell keeps a long song light.
 */
export function notePaths(
  score: Score,
  scaleWith?: Score,
): Map<string, Map<number, string>> {
  const { numerator, denominator } = score.time_signature
  const barLength = (4 * numerator) / denominator
  const byTrack = new Map<string, Map<number, string>>()

  const ranges = new Map<string, [low: number, high: number]>()
  const scaled = [...score.notes, ...(scaleWith?.notes ?? [])]
  for (const { track_id, pitch } of scaled) {
    const [low, high] = ranges.get(track_id) ?? [pitch, pitch]
    ranges.set(track_id, [Math.min(low, pitch), Math.max(high, pitch)])
  }

  for (const note of score.notes) {
    const [low, high] = ranges.get(note.track_id)!
    const rows = Math.max(high - low + 1, SMALLEST_RANGE)
    const bottom = low - (rows - (high - low + 1)) / 2
    const height = CELL_HEIGHT / rows
    const y = CELL_HEIGHT - (note.pitch - bottom + 1) * height

    const start = note.start.numerator / note.start.denominator / barLength
    const end = note.end.numerator / note.end.denominator / barLength
    const paths = byTrack.get(note.track_id) ?? new Map<number, string>()
    byTrack.set(note.track_id, paths)
    const first = Math.floor(start)
    const last = Math.max(first, Math.ceil(end) - 1)
    for (let bar = first; bar <= last; bar++) {
      const left = Math.max(start - bar, 0) * CELL_WIDTH
      const right = Math.min(end - bar, 1) * CELL_WIDTH
      // A gap after each note, so repeated notes do not run together.
      const width = Math.max(right - left - 1.5, 1.5)
      const box = `M${round(left)} ${round(y)}h${round(width)}v${round(height)}h${round(-width)}z`
      paths.set(bar, (paths.get(bar) ?? '') + box)
    }
  }
  return byTrack
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}
