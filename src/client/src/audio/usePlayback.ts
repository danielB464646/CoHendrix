import { useCallback, useEffect, useRef, useState } from 'react'
import type { Score } from '../api/types'
import { createPlayer, type Player } from './player'
import { schedulePlayback, type BarRange } from './schedule'

export interface Playback {
  /** The label of what is playing now, or `null`. */
  playing: string | null
  error: string | null
  play: (label: string, score: Score, bars?: BarRange) => void
  stop: () => void
}

/** One player for the page, so starting one thing stops the other. */
export function usePlayback(): Playback {
  const player = useRef<Player | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => player.current?.stop(), [])

  const play = useCallback((label: string, score: Score, bars?: BarRange) => {
    player.current ??= createPlayer()
    setPlaying(label)
    setError(null)
    player.current
      .play(schedulePlayback(score, bars), () => setPlaying(null))
      .catch((caught: unknown) => {
        setPlaying(null)
        setError(caught instanceof Error ? caught.message : String(caught))
      })
  }, [])

  const stop = useCallback(() => {
    player.current?.stop()
    setPlaying(null)
  }, [])

  return { playing, error, play, stop }
}
