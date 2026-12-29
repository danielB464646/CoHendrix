import { useId, useState, type FormEvent } from 'react'
import type { EditRequest, Score } from '../api/types'
import { regionTooLarge, toLockedRegion, type RegionDraft } from './region'
import './RequestForm.css'

interface RequestFormProps {
  score: Score
  region: RegionDraft
  onRegionChange: (region: RegionDraft) => void
  /** Called with a valid request. Without it, the request cannot be sent yet. */
  onRequest?: (request: EditRequest) => void
}

// The region as form controls, and the request text (FR2, ARD 3.3). Dragging
// on the grid sets the same region; these controls also work from the keyboard
// and can choose tracks that are not next to each other.
export default function RequestForm({
  score,
  region,
  onRegionChange,
  onRequest,
}: RequestFormProps) {
  const id = useId()
  const [text, setText] = useState('')
  const bars = Array.from({ length: score.bar_count }, (_, index) => index + 1)
  const tooLarge = regionTooLarge(region)
  const lockedRegion = toLockedRegion(region)
  const trimmed = text.trim()

  function toggleTrack(trackId: string, checked: boolean) {
    // Keep the Score's track order, whatever order they are ticked in.
    const trackIds = score.tracks
      .map((track) => track.id)
      .filter((other) =>
        other === trackId ? checked : region.trackIds.includes(other),
      )
    onRegionChange({ ...region, trackIds })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lockedRegion && trimmed) {
      onRequest?.({ region: lockedRegion, text: trimmed })
    }
  }

  return (
    <form className="request-form" onSubmit={handleSubmit}>
      <fieldset>
        <legend>Tracks that may change</legend>
        {score.tracks.map((track) => (
          <label key={track.id}>
            <input
              type="checkbox"
              checked={region.trackIds.includes(track.id)}
              onChange={(event) => toggleTrack(track.id, event.target.checked)}
            />
            {track.name || track.id}
          </label>
        ))}
      </fieldset>
      <div className="request-bars">
        <label htmlFor={`${id}-start`}>From bar</label>
        <select
          id={`${id}-start`}
          value={region.startBar}
          onChange={(event) => {
            const startBar = Number(event.target.value)
            const endBar = Math.max(startBar, region.endBar)
            onRegionChange({ ...region, startBar, endBar })
          }}
        >
          {bars.map((bar) => (
            <option key={bar}>{bar}</option>
          ))}
        </select>
        <label htmlFor={`${id}-end`}>to bar</label>
        <select
          id={`${id}-end`}
          value={region.endBar}
          onChange={(event) => {
            const endBar = Number(event.target.value)
            const startBar = Math.min(endBar, region.startBar)
            onRegionChange({ ...region, startBar, endBar })
          }}
        >
          {bars.map((bar) => (
            <option key={bar}>{bar}</option>
          ))}
        </select>
      </div>
      {tooLarge && <p role="alert">{tooLarge}</p>}
      <label htmlFor={`${id}-text`}>What should change?</label>
      <textarea
        id={`${id}-text`}
        rows={3}
        placeholder="For example: make the bass line busier"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" disabled={!onRequest || !lockedRegion || !trimmed}>
        Ask for an edit
      </button>
      {!onRequest && <p>Sending requests is not connected yet.</p>}
    </form>
  )
}
