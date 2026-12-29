import { useCallback, useEffect, useRef, useState } from 'react'
import type { Score } from '../api/types'
import { createPlayer, type Player } from './player'
import { positionAt, schedulePlayback, type Selection } from './schedule'

/** Which play button started the playback. */
export type PlaybackId = 'sketch' | 'before' | 'after'

export interface Playback {
  /** What is playing or paused, or `null`. */
  active: { id: PlaybackId; paused: boolean } | null
  error: string | null
  /** Plays from the start of the selection, or the whole sketch without one. */
  play: (id: PlaybackId, score: Score, selection?: Selection) => void
  pause: () => void
  resume: () => void
  stop: () => void
  /** Where playback is, in bars from the start, or `null`. Read every frame. */
  getPosition: () => number | null
}

/** One player for the page, so starting one thing stops the other. */
export function usePlayback(): Playback {
  const player = useRef<Player | null>(null)
  const source = useRef<{ score: Score; selection?: Selection } | null>(null)
  const [active, setActive] = useState<Playback['active']>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => player.current?.stop(), [])

  const play = useCallback(
    (id: PlaybackId, score: Score, selection?: Selection) => {
      player.current ??= createPlayer()
      source.current = { score, selection }
      setActive({ id, paused: false })
      setError(null)
      player.current
        .play(schedulePlayback(score, selection), () => setActive(null))
        .catch((caught: unknown) => {
          setActive(null)
          setError(caught instanceof Error ? caught.message : String(caught))
        })
    },
    [],
  )

  const stop = useCallback(() => {
    player.current?.stop()
    setActive(null)
  }, [])

  const pause = useCallback(() => {
    // Still loading the sound: there is no place to hold yet.
    if (player.current?.elapsed() == null) return stop()
    player.current.pause()
    setActive((now) => now && { ...now, paused: true })
  }, [stop])

  const resume = useCallback(() => {
    player.current?.resume()
    setActive((now) => now && { ...now, paused: false })
  }, [])

  const getPosition = useCallback(() => {
    const seconds = player.current?.elapsed() ?? null
    if (seconds === null || !source.current) return null
    const { score, selection } = source.current
    return positionAt(score, seconds, selection)
  }, [])

  return { active, error, play, pause, resume, stop, getPosition }
}
