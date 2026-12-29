import type { MusicalTime, Note, Score } from '../api/types'

/** What plays a note: piano recordings or a simple synth. MIDI holds no sound. */
export type Voice = 'piano' | 'lead' | 'bass' | 'drums'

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
const LAST_PIANO = 7 // General MIDI programs 0 to 7 are pianos
const SUSTAIN_PEDAL = 0x40 // MIDI controller 64
const PEDAL_DOWN = 64 // this value or more

/**
 * The notes that sound in the selection (the whole sketch without it), in seconds.
 * A note already sounding at the start is played from there, and a note that
 * goes on past the end is cut. The sustain pedal makes notes sound longer.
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
  const soundingEnd = sustain(score, drums)
  const isPiano = pianoNotes(score)

  const played: PlayedNote[] = []
  for (const note of score.notes) {
    if (bars?.trackIds && !bars.trackIds.includes(note.track_id)) continue
    const start = quarters(note.start)
    const end = soundingEnd(note)
    if (start >= to || (end <= from && start < from)) continue
    const time = seconds(Math.max(start, from))
    played.push({
      time: time - offset,
      duration: seconds(Math.min(end, to)) - time,
      pitch: note.pitch,
      velocity: note.velocity / 127,
      voice: drums.has(note.track_id)
        ? 'drums'
        : isPiano(note)
          ? 'piano'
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

/**
 * Whether a note is played by a piano: the instrument its channel has when the
 * note starts. A channel for which the file names no instrument is not a piano.
 */
function pianoNotes(score: Score): (note: Note) => boolean {
  const channels = new Map(
    score.tracks.map((track) => [track.id, track.channel]),
  )
  const programs = score.midi_events
    .filter((event) => event.type === 'program_change')
    .map((event) => ({
      channel: (parseInt(event.message_hex.slice(0, 2), 16) & 0x0f) + 1,
      program: parseInt(event.message_hex.slice(2, 4), 16),
      at: quarters(event.time),
      source: event.source_track,
      index: event.event_index,
    }))
    .sort((a, b) => a.at - b.at || a.source - b.source || a.index - b.index)
  return (note) => {
    const start = quarters(note.start)
    const current = programs.findLast(
      ({ channel, at }) =>
        channel === channels.get(note.track_id) && at <= start,
    )
    return current !== undefined && current.program <= LAST_PIANO
  }
}

/**
 * A function from a note to when it stops sounding, in quarter notes. A note
 * that ends while the pedal of its channel is down sounds until the pedal is
 * lifted or its pitch is played again on that channel. Tracks can share a
 * channel, so every track counts here, also one that is not played.
 */
function sustain(score: Score, drums: Set<string>): (note: Note) => number {
  const channels = new Map(
    score.tracks.map((track) => [track.id, track.channel]),
  )
  const channelOf = (note: Note) => channels.get(note.track_id) ?? 0
  const pedals = pedalSpans(score)
  const key = (note: Note) => `${channelOf(note)}:${note.pitch}`
  const onsets = new Map<string, number[]>()
  for (const note of score.notes) {
    const starts = onsets.get(key(note))
    if (starts) starts.push(quarters(note.start))
    else onsets.set(key(note), [quarters(note.start)])
  }
  for (const starts of onsets.values()) starts.sort((a, b) => a - b)

  return (note) => {
    const start = quarters(note.start)
    const end = quarters(note.end)
    if (drums.has(note.track_id)) return end
    // At one instant a lift comes first, then note ends, then a press. So a
    // pedal pressed exactly when a note ends does not hold it.
    const pedal = pedals
      .get(channelOf(note))
      ?.find((span) => span.down < end && end < span.up)
    if (!pedal) return end
    // Later than its own start, for a note of length zero.
    const again = onsets
      .get(key(note))
      ?.find((onset) => onset >= end && onset > start)
    return Math.min(pedal.up, again ?? Infinity)
  }
}

interface PedalSpan {
  /** Quarter notes from the start of the sketch. */
  down: number
  up: number
}

/** When the sustain pedal is down, for each channel (1 to 16). */
function pedalSpans(score: Score): Map<number, PedalSpan[]> {
  const events = score.midi_events
    .filter((event) => event.type === 'control_change')
    .map((event) => {
      const [status, controller, value] = [0, 2, 4].map((at) =>
        parseInt(event.message_hex.slice(at, at + 2), 16),
      )
      return {
        channel: (status & 0x0f) + 1,
        controller,
        down: value >= PEDAL_DOWN,
        at: quarters(event.time),
        source: event.source_track,
        index: event.event_index,
      }
    })
    .filter((event) => event.controller === SUSTAIN_PEDAL)
    .sort((a, b) => a.at - b.at || a.source - b.source || a.index - b.index)

  const spans = new Map<number, PedalSpan[]>()
  const pressed = new Map<number, PedalSpan>()
  for (const { channel, down, at } of events) {
    const current = pressed.get(channel)
    if (down && !current) {
      // Lasts to the end of the sketch unless it is lifted.
      const span = { down: at, up: quarters(score.duration) }
      pressed.set(channel, span)
      const earlier = spans.get(channel)
      if (earlier) earlier.push(span)
      else spans.set(channel, [span])
    } else if (!down && current) {
      current.up = at
      pressed.delete(channel)
    }
  }
  return spans
}

function quarters(time: MusicalTime): number {
  return time.numerator / time.denominator
}

/** A function from quarter notes to seconds that follows every tempo change. */
function tempoMap(score: Score): (quarters: number) => number {
  const changes = score.tempo_events
    .map((event) => ({
      at: quarters(event.time),
      tempo: event.microseconds_per_quarter,
    }))
    .sort((a, b) => a.at - b.at)
  return (target) => {
    let total = 0
    let position = 0
    let tempo = DEFAULT_TEMPO
    for (const change of changes) {
      if (change.at >= target) break
      total += (change.at - position) * tempo
      position = change.at
      tempo = change.tempo
    }
    return (total + (target - position) * tempo) / 1_000_000
  }
}
