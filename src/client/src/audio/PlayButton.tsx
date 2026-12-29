import type { Score } from '../api/types'
import './PlayButton.css'
import type { Selection } from './schedule'
import type { Playback, PlaybackId } from './usePlayback'

interface PlayButtonProps {
  id: PlaybackId
  /** What it plays, such as "sketch"; read after "Play" or "Pause". */
  what: string
  score: Score
  /** The whole sketch without it. */
  selection?: Selection
  playback: Playback
}

const ICONS = {
  play: 'M7 4v16l13-8z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  stop: 'M5 5h14v14H5z',
}

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={ICONS[name]} fill="currentColor" />
    </svg>
  )
}

/** Play, then pause and go on; a stop button goes back to the start. */
export default function PlayButton({
  id,
  what,
  score,
  selection,
  playback,
}: PlayButtonProps) {
  const active = playback.active?.id === id ? playback.active : null
  const playing = active !== null && !active.paused
  const label = `${playing ? 'Pause' : 'Play'} ${what}`

  function handleClick() {
    if (playing) playback.pause()
    else if (active) playback.resume()
    else playback.play(id, score, selection)
  }

  return (
    <span className="play-button">
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={handleClick}
      >
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      {active && (
        <button
          type="button"
          aria-label={`Stop ${what}`}
          title={`Stop ${what}`}
          onClick={playback.stop}
        >
          <Icon name="stop" />
        </button>
      )}
    </span>
  )
}
