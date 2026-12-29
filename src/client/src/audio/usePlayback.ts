import { useCallback, useEffect, useRef, useState } from 'react'
import type { Score } from '../api/types'
import { createPlayer, type Player } from './player'
import { positionAt, schedulePlayback, type BarRange } from './schedule'

export interface Playback {
  /** The label of what is playing now, or `null`. */
  playing: string | null
  error: string | null
  play: (label: string, score: Score, bars?: BarRange) => void
  stop: () => void
  /** Where playback is, in bars from the start, or `null`. Read every frame. */
  getPosition: () => number | null
}

/** One player for the page, so starting one thing stops the other. */
export function usePlayback(): Playback {
  const player = useRef<Player | null>(null)
  const source = useRef<{ score: Score; bars?: BarRange } | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => player.current?.stop(), [])

  const play = useCallback((label: string, score: Score, bars?: BarRange) => {
    player.current ??= createPlayer()
    source.current = { score, bars }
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

  const getPosition = useCallback(() => {
    const seconds = player.current?.elapsed() ?? null
    if (seconds === null || !source.current) return null
    return positionAt(source.current.score, seconds, source.current.bars)
  }, [])

  return { playing, error, play, stop, getPosition }
}
