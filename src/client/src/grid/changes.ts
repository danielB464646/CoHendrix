import type { MusicalTime, Patch, Score, TimeSignature } from '../api/types'
import { barIndexAt } from './bars'

/** One line of the change list the producer reviews (FR5). */
export interface NoteChange {
  key: string
  kind: 'Added' | 'Removed' | 'Changed'
  track: string
  before: string | null
  after: string | null
}

interface Sound {
  pitch: number
  velocity: number
  start: MusicalTime
  end: MusicalTime
}

/** Every note the patch adds, removes or changes, in time order. */
export function listChanges(score: Score, patch: Patch): NoteChange[] {
  const tracks = new Map(score.tracks.map((track) => [track.id, track]))
  const notes = new Map(score.notes.map((note) => [note.id, note]))
  const rows: { at: number; change: NoteChange }[] = []

  function add(
    kind: NoteChange['kind'],
    id: string,
    trackId: string,
    before: Sound | null,
    after: Sound | null,
  ) {
    const track = tracks.get(trackId)
    const show = (sound: Sound | null) =>
      sound && describe(sound, score.time_signature, track?.is_drum ?? false)
    const { start } = (before ?? after)!
    rows.push({
      at: start.numerator / start.denominator,
      change: {
        key: `${kind}-${id}`,
        kind,
        track: track?.name ?? trackId,
        before: show(before),
        after: show(after),
      },
    })
  }

  for (const note of patch.added) {
    add('Added', note.id, note.track_id, null, note)
  }
  for (const id of patch.removed) {
    const note = notes.get(id)
    if (note) add('Removed', id, note.track_id, note, null)
  }
  for (const change of patch.changed) {
    const note = notes.get(change.note_id)
    if (note) add('Changed', note.id, note.track_id, note, change)
  }
  return rows.sort((a, b) => a.at - b.at).map((row) => row.change)
}

function describe(sound: Sound, meter: TimeSignature, isDrum: boolean): string {
  const pitch = isDrum ? `drum ${sound.pitch}` : pitchName(sound.pitch)
  const { start, end } = sound
  const quarters =
    end.numerator / end.denominator - start.numerator / start.denominator
  const beats = decimal((quarters * meter.denominator) / 4)
  return `${pitch}, bar ${position(start, meter)}, length ${beats}, velocity ${sound.velocity}`
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

/** MIDI 60 is C4 here; some DAWs call it C3, so the number is shown too. */
export function pitchName(pitch: number): string {
  return `${NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1} (${pitch})`
}

/** Bar and beat, both from 1. A beat is one unit of the meter's denominator. */
export function position(time: MusicalTime, meter: TimeSignature): string {
  const bar = barIndexAt(time, meter)
  const beats = (time.numerator * meter.denominator) / (time.denominator * 4)
  return `${bar + 1} beat ${decimal(beats - bar * meter.numerator + 1)}`
}

function decimal(value: number): string {
  return String(Math.round(value * 100) / 100)
}
