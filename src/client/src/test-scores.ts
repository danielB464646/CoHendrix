// Scores for tests: the shared contract fixtures, and a builder for synthetic
// sketches of any size.
import type { Note, Score, Track } from './api/types'
import crossingBar from '../../../tests/fixtures/contracts/score-crossing-bar.json'
import drums from '../../../tests/fixtures/contracts/score-drums.json'

/** 4/4, one bar, a piano track and a drum track (channel 10). */
export const drumsScore = drums as Score

/** 6/8, two bars, one track whose notes cross the bar line. */
export const crossingBarScore = crossingBar as Score

interface SketchNote {
  track: number
  /** Start and end in quarter notes from zero. */
  start: number
  end: number
}

/**
 * A synthetic 4/4 Score with `trackCount` tracks (the last one a drum track
 * when `withDrums` is set) and the given notes. Only the fields the grid
 * reads are meaningful.
 */
export function makeScore(
  bars: number,
  trackCount: number,
  notes: SketchNote[],
  withDrums = false,
): Score {
  const tracks: Track[] = Array.from({ length: trackCount }, (_, i) => {
    const isDrum = withDrums && i === trackCount - 1
    return {
      id: `track-${i}`,
      name: isDrum ? 'Drums' : `Track ${i + 1}`,
      source_track: 0,
      channel: isDrum ? 10 : i + 1,
      is_drum: isDrum,
    }
  })
  return {
    midi_type: 0,
    source_track_count: 1,
    time_signature: { numerator: 4, denominator: 4 },
    duration: { numerator: bars * 4, denominator: 1 },
    tracks,
    notes: notes.map((note, i): Note => ({
      id: `note-${i}`,
      track_id: `track-${note.track}`,
      pitch: 60,
      velocity: 100,
      start: { numerator: note.start * 4, denominator: 4 },
      end: { numerator: note.end * 4, denominator: 4 },
      on_index: 2 * i,
      off_index: 2 * i + 1,
      release_velocity: 0,
      release_as_note_on: false,
    })),
    tempo_events: [],
    midi_events: [],
    bar_count: bars,
  }
}
