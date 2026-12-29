import type { Score } from '../api/types'

/** Which simple synth plays a note. MIDI holds notes, not sound. */
export type Voice = 'lead' | 'bass' | 'drums'

export interface PlayedNote {
  /** Seconds from the start of playback. */
  time: number
  duration: number
  pitch: number
  /** 0 to 1. */
  velocity: number
  voice: Voice
}

/** Bars counted from 1, both included. */
export interface BarRange {
  startBar: number
  endBar: number
}

/** What to play: some bars, of some tracks or of all of them. */
export interface Selection extends BarRange {
  trackIds?: string[]
}

const DEFAULT_TEMPO = 500_000 // microseconds per quarter note: 120 BPM
const BASS_BELOW = 48

/**
 * The notes that sound in the selection (the whole sketch without it), in seconds.
 * A note already sounding at the start is played from there, and a note that
 * goes on past the end is cut.
 */
export function schedulePlayback(score: Score, bars?: Selection): PlayedNote[] {
  const { numerator, denominator } = score.time_signature
  const barLength = (4 * numerator) / denominator
  const from = bars ? (bars.startBar - 1) * barLength : 0
  const to = bars ? bars.endBar * barLength : Infinity
  const seconds = tempoMap(score)
  const offset = seconds(from)
  const drums = new Set(
    score.tracks.filter((track) => track.is_drum).map((track) => track.id),
  )

  const played: PlayedNote[] = []
  for (const note of score.notes) {
    if (bars?.trackIds && !bars.trackIds.includes(note.track_id)) continue
    const start = note.start.numerator / note.start.denominator
    const end = note.end.numerator / note.end.denominator
    if (start >= to || (end <= from && start < from)) continue
    const time = seconds(Math.max(start, from))
    played.push({
      time: time - offset,
      duration: seconds(Math.min(end, to)) - time,
      pitch: note.pitch,
      velocity: note.velocity / 127,
      voice: drums.has(note.track_id)
        ? 'drums'
        : note.pitch < BASS_BELOW
          ? 'bass'
          : 'lead',
    })
  }
  return played.sort((a, b) => a.time - b.time)
}

/**
 * The place in the sketch reached `seconds` after playback of `bars` began, in
 * bars from the start of the sketch: 2.5 is the middle of bar 3.
 */
export function positionAt(
  score: Score,
  seconds: number,
  bars?: BarRange,
): number {
  const { numerator, denominator } = score.time_signature
  const barLength = (4 * numerator) / denominator
  const from = bars ? bars.startBar - 1 : 0
  const to = bars ? bars.endBar : score.bar_count
  const toSeconds = tempoMap(score)
  const target = toSeconds(from * barLength) + Math.max(seconds, 0)
  // Time only grows along the sketch, so halve the range until it is exact
  // enough: 20 steps are far below one pixel, whatever the tempo changes.
  let low = from
  let high = to
  for (let step = 0; step < 20; step++) {
    const middle = (low + high) / 2
    if (toSeconds(middle * barLength) < target) low = middle
    else high = middle
  }
  return high
}

/** A function from quarter notes to seconds that follows every tempo change. */
function tempoMap(score: Score): (quarters: number) => number {
  const changes = score.tempo_events
    .map((event) => ({
      at: event.time.numerator / event.time.denominator,
      tempo: event.microseconds_per_quarter,
    }))
    .sort((a, b) => a.at - b.at)
  return (quarters) => {
    let total = 0
    let position = 0
    let tempo = DEFAULT_TEMPO
    for (const change of changes) {
      if (change.at >= quarters) break
      total += (change.at - position) * tempo
      position = change.at
      tempo = change.tempo
    }
    return (total + (quarters - position) * tempo) / 1_000_000
  }
}
