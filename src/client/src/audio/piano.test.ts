import { describe, expect, it } from 'vitest'
import { recordingFor } from './piano'

describe('recordingFor', () => {
  it.each([
    [21, 'A0.mp3'],
    [24, 'C1.mp3'],
    [60, 'C4.mp3'],
    [66, 'Fs4.mp3'],
    [69, 'A4.mp3'],
    [108, 'C8.mp3'],
  ])('plays pitch %i from its own recording', (pitch, file) => {
    expect(recordingFor(pitch)).toEqual({ file, rate: 1 })
  })

  it('shifts the closest recording for the pitches between', () => {
    expect(recordingFor(61)).toEqual({ file: 'C4.mp3', rate: 2 ** (1 / 12) })
    expect(recordingFor(62)).toEqual({ file: 'Ds4.mp3', rate: 2 ** (-1 / 12) })
  })

  it('uses the outer recordings beyond the piano range', () => {
    expect(recordingFor(9)).toEqual({ file: 'A0.mp3', rate: 0.5 })
    expect(recordingFor(120)).toEqual({ file: 'C8.mp3', rate: 2 })
  })
})
