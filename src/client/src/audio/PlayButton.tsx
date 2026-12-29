import type { Score } from '../api/types'
import type { BarRange } from './schedule'
import type { Playback } from './usePlayback'

interface PlayButtonProps {
  label: string
  score: Score
  /** The whole sketch without it. */
  bars?: BarRange
  playback: Playback
}

export default function PlayButton({
  label,
  score,
  bars,
  playback,
}: PlayButtonProps) {
  const active = playback.playing === label
  return (
    <button
      type="button"
      onClick={() =>
        active ? playback.stop() : playback.play(label, score, bars)
      }
    >
      {active ? `Stop (${label.toLowerCase()})` : label}
    </button>
  )
}
