import { useId, useState, type FormEvent } from 'react'
import type { EditRequest, ModelList, Score } from '../api/types'
import ModelPicker from './ModelPicker'
import {
  MAX_REGION_TRACKS,
  toLockedRegion,
  withEndBar,
  withStartBar,
  type RegionDraft,
} from './region'
import './RequestForm.css'

interface RequestFormProps {
  score: Score
  region: RegionDraft
  onRegionChange: (region: RegionDraft) => void
  /** The models to choose from, or `null` while they are not known. */
  models: ModelList | null
  /** Called with a valid request. */
  onRequest: (request: EditRequest) => void
  /** A request is running; only one at a time. */
  busy: boolean
}

// The region as form controls, and the request text (FR2, ARD 3.3). Dragging
// on the grid sets the same region; these controls also work from the keyboard
// and can choose tracks that are not next to each other.
export default function RequestForm({
  score,
  region,
  onRegionChange,
  models,
  onRequest,
  busy,
}: RequestFormProps) {
  const id = useId()
  const [text, setText] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)
  const model = chosen ?? models?.default
  const bars = Array.from({ length: score.bar_count }, (_, index) => index + 1)
  const tracksFull = region.trackIds.length >= MAX_REGION_TRACKS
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
      onRequest({
        region: lockedRegion,
        text: trimmed,
        ...(model && { model }),
      })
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
              disabled={tracksFull && !region.trackIds.includes(track.id)}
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
          onChange={(event) =>
            onRegionChange(withStartBar(region, Number(event.target.value)))
          }
        >
          {bars.map((bar) => (
            <option key={bar}>{bar}</option>
          ))}
        </select>
        <label htmlFor={`${id}-end`}>to bar</label>
        <select
          id={`${id}-end`}
          value={region.endBar}
          onChange={(event) =>
            onRegionChange(withEndBar(region, Number(event.target.value)))
          }
        >
          {bars.map((bar) => (
            <option key={bar}>{bar}</option>
          ))}
        </select>
      </div>
      <label htmlFor={`${id}-text`}>What should change?</label>
      <textarea
        id={`${id}-text`}
        rows={3}
        placeholder="For example: make the bass line busier"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {models && models.models.length > 0 && model && (
        <ModelPicker
          id={`${id}-model`}
          list={models}
          value={model}
          onChange={setChosen}
          disabled={busy}
        />
      )}
      <button type="submit" disabled={busy || !lockedRegion || !trimmed}>
        {busy ? 'Asking…' : 'Ask for an edit'}
      </button>
    </form>
  )
}
