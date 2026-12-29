import { beforeEach, describe, expect, it, vi } from 'vitest'
import { drumFor, loadDrums } from './drums'

describe('drumFor', () => {
  it.each([
    [36, 'kick.mp3'],
    [38, 'snare.mp3'],
    [42, 'hat-closed.mp3'],
    [49, 'crash.mp3'],
  ])('plays drum note %i from %s', (pitch, file) => {
    expect(drumFor(pitch)).toEqual({ file, rate: 1 })
  })

  it('makes each tom higher than the one before', () => {
    const [low, high] = [
      [41, 43, 45],
      [47, 48, 50],
    ].map((pitches) => pitches.map((pitch) => drumFor(pitch)!))
    for (const toms of [low, high]) {
      expect(new Set(toms.map(({ file }) => file)).size).toBe(1)
      expect(toms[0].rate).toBeLessThan(toms[1].rate)
      expect(toms[1].rate).toBeLessThan(toms[2].rate)
    }
  })

  it('has no recording for other percussion', () => {
    expect(drumFor(39)).toBeNull() // clap
    expect(drumFor(60)).toBeNull() // bongo
  })

  it('has a file for every recording', () => {
    const files = Object.keys(import.meta.glob('/public/drums/*.mp3')).map(
      (path) => path.split('/').at(-1),
    )
    for (let pitch = 0; pitch < 128; pitch++) {
      const drum = drumFor(pitch)
      if (drum) expect(files).toContain(drum.file)
    }
  })
})

describe('loadDrums', () => {
  class Source {
    fadeOut = 0
    start = vi.fn()
    stop = vi.fn()
    connect = () => this
    constructor() {
      sources.push(this)
    }
  }
  let sources: Source[] = []
  const tone = {
    ToneAudioBuffer: { fromUrl: async () => ({}) },
    ToneBufferSource: Source,
    now: () => 9,
  }
  const load = () => loadDrums(tone as never, {} as never)

  beforeEach(() => {
    sources = []
  })

  it.each([42, 44, 46])('note %i silences an open hi-hat', async (pitch) => {
    const drums = await load()
    drums.play(46, 0.8, 1)
    drums.play(36, 0.8, 1.5)
    expect(sources[0].stop).not.toHaveBeenCalled()
    drums.play(pitch, 0.8, 2)
    expect(sources[0].stop).toHaveBeenCalledExactlyOnceWith(2)
    expect(sources[1].stop).not.toHaveBeenCalled()
  })

  it('silences everything at once', async () => {
    const drums = await load()
    drums.play(49, 0.8, 1)
    drums.play(36, 0.8, 1)
    drums.releaseAll()
    for (const { stop } of sources) expect(stop).toHaveBeenCalledWith(9)
  })
})
