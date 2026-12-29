import type { ToneAudioNode, ToneBufferSource } from 'tone'

type Tone = typeof import('tone')

interface Hit {
  file: string
  /** How much faster to play it: higher and lower toms share a recording. */
  rate: number
}

const hit = (name: string, semitones = 0): Hit => ({
  file: `${name}.mp3`,
  rate: 2 ** (semitones / 12),
})

// Recordings of a real drum kit by General MIDI drum note. Credit and how they
// were made: public/drums/README.md. Notes that are not here keep the synths.
const HITS: Record<number, Hit> = {
  35: hit('kick'),
  36: hit('kick'),
  37: hit('rim'),
  38: hit('snare'),
  40: hit('snare'),
  41: hit('tom-low', -2),
  42: hit('hat-closed'),
  43: hit('tom-low'),
  44: hit('hat-pedal'),
  45: hit('tom-low', 2),
  46: hit('hat-open'),
  47: hit('tom-high', -2),
  48: hit('tom-high'),
  49: hit('crash'),
  50: hit('tom-high', 2),
  51: hit('ride'),
  52: hit('crash', -2),
  53: hit('ride-bell'),
  54: hit('tambourine'),
  55: hit('splash'),
  56: hit('cowbell'),
  57: hit('crash', 1),
  59: hit('ride', 1),
  81: hit('triangle'),
}

const OPEN_HAT = 46
const HATS = [42, 44, OPEN_HAT]
/** How fast closing the hi-hat silences an open one, in seconds. */
const CHOKE = 0.04
const STOP_FADE = 0.05

export interface Drums {
  play(pitch: number, velocity: number, time: number): void
  releaseAll(): void
}

/** The recording for a drum note, or `null` when there is none. */
export function drumFor(pitch: number): Hit | null {
  return HITS[pitch] ?? null
}

/** Loads the recordings (about 260 kB). Rejects when one cannot be loaded. */
export async function loadDrums(
  tone: Tone,
  output: ToneAudioNode,
): Promise<Drums> {
  const files = [...new Set(Object.values(HITS).map(({ file }) => file))]
  const buffers = new Map(
    await Promise.all(
      files.map(
        async (file) =>
          [
            file,
            await tone.ToneAudioBuffer.fromUrl(
              `${import.meta.env.BASE_URL}drums/${file}`,
            ),
          ] as const,
      ),
    ),
  )
  const sounding = new Set<ToneBufferSource>()
  let openHat: ToneBufferSource | null = null

  function silence(source: ToneBufferSource, fade: number, time: number) {
    source.fadeOut = fade
    source.stop(time)
  }

  return {
    // A drum rings out by itself, so the length of the note does not count.
    play(pitch, velocity, time) {
      const drum = drumFor(pitch)
      if (!drum) return
      if (HATS.includes(pitch) && openHat) {
        silence(openHat, CHOKE, time)
        openHat = null
      }
      const source = new tone.ToneBufferSource({
        url: buffers.get(drum.file),
        playbackRate: drum.rate,
        onended: () => {
          sounding.delete(source)
          if (openHat === source) openHat = null
        },
      }).connect(output)
      sounding.add(source)
      source.start(time, 0, undefined, velocity)
      if (pitch === OPEN_HAT) openHat = source
    },
    releaseAll() {
      for (const source of sounding) silence(source, STOP_FADE, tone.now())
      sounding.clear()
      openHat = null
    },
  }
}
