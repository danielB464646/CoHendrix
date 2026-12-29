import type { ToneAudioNode, ToneBufferSource } from 'tone'

type Tone = typeof import('tone')

// Recordings of the Salamander Grand Piano, every third semitone from A0 to
// C8. License and credit: public/piano/README.md.
const LOWEST = 21 // A0
const STEP = 3
const COUNT = 30
const NAMES = ['A', 'C', 'Ds', 'Fs']

/** How long a string takes to fall silent when its key is let go, in seconds. */
const DAMPING = 0.3
const STOP_FADE = 0.05

export interface Piano {
  play(pitch: number, velocity: number, duration: number, time: number): void
  releaseAll(): void
}

/** The closest recording to a MIDI pitch, and how much faster to play it. */
export function recordingFor(pitch: number): { file: string; rate: number } {
  const index = Math.min(
    Math.max(Math.round((pitch - LOWEST) / STEP), 0),
    COUNT - 1,
  )
  return {
    file: fileAt(index),
    rate: 2 ** ((pitch - LOWEST - index * STEP) / 12),
  }
}

/** Octave numbers change at C, so A0 is followed by C1. */
function fileAt(index: number): string {
  return `${NAMES[index % 4]}${Math.floor((index + 3) / 4)}.mp3`
}

/** Loads the recordings (about 2 MB). Rejects when one cannot be loaded. */
export async function loadPiano(
  tone: Tone,
  output: ToneAudioNode,
): Promise<Piano> {
  const files = Array.from({ length: COUNT }, (_, index) => fileAt(index))
  const buffers = new Map(
    await Promise.all(
      files.map(
        async (file) =>
          [
            file,
            await tone.ToneAudioBuffer.fromUrl(
              `${import.meta.env.BASE_URL}piano/${file}`,
            ),
          ] as const,
      ),
    ),
  )
  const sounding = new Set<ToneBufferSource>()

  return {
    // One source for each note, so the end of one never cuts another.
    play(pitch, velocity, duration, time) {
      const { file, rate } = recordingFor(pitch)
      const source = new tone.ToneBufferSource({
        url: buffers.get(file),
        playbackRate: rate,
        fadeOut: DAMPING,
        curve: 'exponential',
        onended: () => sounding.delete(source),
      }).connect(output)
      sounding.add(source)
      source.start(time, 0, undefined, velocity)
      source.stop(time + duration)
    },
    releaseAll() {
      for (const source of sounding) {
        source.fadeOut = STOP_FADE
        source.stop(tone.now())
      }
      sounding.clear()
    },
  }
}
