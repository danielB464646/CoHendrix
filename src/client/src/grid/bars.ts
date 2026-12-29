import type { MusicalTime, Score, TimeSignature } from '../api/types'

// Bar arithmetic for the track × bar grid, following the Score contract (see
// "Score and MIDI import" in the README): positions are exact fractions of a
// quarter note from zero, and a bar is `4 * numerator / denominator` quarters.
// Everything stays in integers, so a note ending exactly on a bar line never
// spills into the next bar through rounding.

/** Zero-based index of the bar that contains `time`. */
export function barIndexAt(time: MusicalTime, meter: TimeSignature): number {
  // time / barLength = (n / d) / (4 * num / den) = (n * den) / (d * 4 * num)
  return Math.floor(
    (time.numerator * meter.denominator) /
      (time.denominator * 4 * meter.numerator),
  )
}

/**
 * Zero-based indexes of the first and last bar a note sounds in. A note that
 * ends exactly on a bar line does not occupy the following bar; a note with
 * no length occupies the bar it starts in.
 */
export function barSpan(
  start: MusicalTime,
  end: MusicalTime,
  meter: TimeSignature,
): [first: number, last: number] {
  const first = barIndexAt(start, meter)
  const numerator = end.numerator * meter.denominator
  const denominator = end.denominator * 4 * meter.numerator
  const endsAfter = Math.ceil(numerator / denominator) - 1
  return [first, Math.max(first, endsAfter)]
}

/** Zero-based bar indexes by track ID. */
export type BarsByTrack = Map<string, Set<number>>

/** For each track ID, the zero-based indexes of the bars that have notes. */
export function barsWithNotes(score: Score): BarsByTrack {
  const lastBar = Math.max(0, score.bar_count - 1)
  const byTrack = new Map<string, Set<number>>(
    score.tracks.map((track) => [track.id, new Set<number>()]),
  )
  for (const note of score.notes) {
    const bars = byTrack.get(note.track_id)
    if (!bars) continue
    const [first, last] = barSpan(note.start, note.end, score.time_signature)
    for (let bar = first; bar <= Math.min(last, lastBar); bar++) bars.add(bar)
  }
  return byTrack
}
