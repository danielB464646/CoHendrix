import { useState } from 'react'
import type { ApiClient } from '../api/client'
import { describeError } from '../api/errors'
import type { EditRequest, EditResult, Score } from '../api/types'
import PlayButton from '../audio/PlayButton'
import { usePlayback } from '../audio/usePlayback'
import type { BarsByTrack } from '../grid/bars'
import { changedBars } from '../grid/changes'
import EditOutcome from '../grid/EditOutcome'
import { emptyRegion, MAX_REGION_BARS, MAX_REGION_TRACKS } from '../grid/region'
import ExportButton from '../grid/ExportButton'
import Playhead from '../grid/Playhead'
import RequestForm from '../grid/RequestForm'
import TrackBarGrid from '../grid/TrackBarGrid'

interface GridPageProps {
  /** The uploaded Score, or `null` before a sketch is uploaded. */
  score: Score | null
  /** Called with the edited Score when the producer accepts an edit. */
  onScoreChange: (score: Score) => void
  api: Pick<ApiClient, 'requestEdit' | 'exportMidi'>
}

type Status =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'done'; result: EditResult }
  | { kind: 'error'; message: string }
  | { kind: 'decided'; message: string }

export default function GridPage({ score, onScoreChange, api }: GridPageProps) {
  const [region, setRegion] = useState(emptyRegion)
  // Shown from the answer until the next request, unless the edit is rejected.
  const [changed, setChanged] = useState<BarsByTrack | null>(null)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  const playback = usePlayback()

  async function handleRequest(request: EditRequest) {
    if (!score) return
    setStatus({ kind: 'asking' })
    setChanged(null)
    try {
      const result = await api.requestEdit(score, request)
      setStatus({ kind: 'done', result })
      if (result.patch) setChanged(changedBars(score, result.patch))
    } catch (error) {
      setStatus({ kind: 'error', message: describeError(error) })
    }
  }

  function handleAccept(edited: Score) {
    playback.stop()
    onScoreChange(edited)
    setStatus({
      kind: 'decided',
      message: 'Edit accepted. It is part of the sketch and of the export.',
    })
  }

  function handleReject() {
    playback.stop()
    setChanged(null)
    setStatus({
      kind: 'decided',
      message: 'Edit rejected. The sketch is unchanged.',
    })
  }

  // While an edit waits for a decision, the grid draws the sketch with it.
  const proposed = status.kind === 'done' ? status.result.score : null

  return (
    <section aria-labelledby="grid-heading">
      <h2 id="grid-heading">Track × bar grid</h2>
      {score ? (
        <>
          <p>{summarise(score)}</p>
          <p>
            Drag over the bars that may change, up to {MAX_REGION_BARS} bars ×{' '}
            {MAX_REGION_TRACKS} tracks in one request. Everything else is
            protected.
          </p>
          <TrackBarGrid
            score={proposed ?? score}
            region={region}
            changed={changed}
            onRegionChange={setRegion}
          >
            {playback.playing && (
              <Playhead getPosition={playback.getPosition} />
            )}
          </TrackBarGrid>
          {changed && (
            <p>
              Green with a dot: the edit changes that bar. The new notes are
              shown.
            </p>
          )}
          {region.trackIds.length > 0 && (
            <p>
              Marked: {count(region.endBar - region.startBar + 1, 'bar')} ×{' '}
              {count(region.trackIds.length, 'track')}.
            </p>
          )}
          <p className="outcome-actions">
            <PlayButton label="Play sketch" score={score} playback={playback} />
            {region.trackIds.length > 0 && (
              <PlayButton
                label="Play marked bars"
                score={score}
                bars={region}
                playback={playback}
              />
            )}
          </p>
          {playback.error && (
            <p role="alert">Playback failed: {playback.error}</p>
          )}
          <RequestForm
            score={score}
            region={region}
            onRegionChange={setRegion}
            onRequest={handleRequest}
            busy={status.kind === 'asking'}
          />
          {status.kind === 'asking' && (
            <p role="status">Asking the LLM. This can take up to a minute.</p>
          )}
          {status.kind === 'done' && (
            <EditOutcome
              score={score}
              result={status.result}
              playback={playback}
              onAccept={handleAccept}
              onReject={handleReject}
            />
          )}
          {status.kind === 'decided' && <p role="status">{status.message}</p>}
          {status.kind === 'error' && (
            <p role="alert">The request failed: {status.message}</p>
          )}
          <ExportButton score={score} api={api} />
        </>
      ) : (
        <p>No sketch uploaded yet. Upload a MIDI sketch to see its grid.</p>
      )}
    </section>
  )
}

function summarise(score: Score): string {
  const { numerator, denominator } = score.time_signature
  return `${count(score.tracks.length, 'track')}, ${count(score.bar_count, 'bar')} in ${numerator}/${denominator}.`
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}
