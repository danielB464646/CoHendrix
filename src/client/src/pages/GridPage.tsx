import { useEffect, useRef, useState } from 'react'
import type { ApiClient } from '../api/client'
import { describeError } from '../api/errors'
import type {
  Decision,
  EditRequest,
  EditResult,
  KeyEstimate,
  ModelList,
  Score,
} from '../api/types'
import PlayButton from '../audio/PlayButton'
import { usePlayback } from '../audio/usePlayback'
import AskingStatus from '../grid/AskingStatus'
import type { BarsByTrack } from '../grid/bars'
import { changedBars } from '../grid/changes'
import EditOutcome from '../grid/EditOutcome'
import {
  emptyRegion,
  MAX_REGION_BARS,
  MAX_REGION_TRACKS,
  type RegionDraft,
} from '../grid/region'
import ExportButton from '../grid/ExportButton'
import Playhead from '../grid/Playhead'
import RequestForm from '../grid/RequestForm'
import TrackBarGrid from '../grid/TrackBarGrid'

interface GridPageProps {
  /** The uploaded Score, or `null` before a sketch is uploaded. */
  score: Score | null
  /** Called with the edited Score when the producer accepts an edit. */
  onScoreChange: (score: Score) => void
  api: Pick<
    ApiClient,
    | 'listModels'
    | 'estimateKey'
    | 'requestEdit'
    | 'recordDecision'
    | 'exportMidi'
  >
  /** False while another page is shown. Requests go on, playback stops. */
  visible?: boolean
}

type Status =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'done'; result: EditResult }
  | { kind: 'error'; message: string }
  | { kind: 'decided'; message: string }

export default function GridPage({
  score,
  onScoreChange,
  api,
  visible = true,
}: GridPageProps) {
  const [region, setRegion] = useState(emptyRegion)
  // Shown from the answer until the next request, unless the edit is rejected.
  const [changed, setChanged] = useState<BarsByTrack | null>(null)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  const [models, setModels] = useState<ModelList | null>(null)

  // Kept with its sketch, so an edited sketch never shows the old key.
  const [found, setFound] = useState<{
    score: Score
    key: KeyEstimate
  } | null>(null)

  const playback = usePlayback()
  const { stop: stopPlayback } = playback
  const running = useRef<AbortController | null>(null)
  /** The run of an edit that waits for a decision. */
  const waitingRun = useRef<string | null>(null)

  useEffect(() => {
    if (!visible) stopPlayback()
  }, [visible, stopPlayback])

  // A new sketch replaces this page. An edit of the old one can no longer be
  // accepted, so its request is cancelled, or its run is recorded as rejected.
  useEffect(
    () => () => {
      running.current?.abort()
      if (waitingRun.current) {
        api.recordDecision(waitingRun.current, 'rejected').catch(() => {})
        waitingRun.current = null
      }
    },
    [api],
  )

  useEffect(() => {
    let current = true
    api
      .listModels()
      .then((list) => current && setModels(list))
      // Without a list the server uses its default model.
      .catch(() => {})
    return () => {
      current = false
    }
  }, [api])

  useEffect(() => {
    if (!score) return
    let current = true
    api
      .estimateKey(score)
      .then((key) => current && setFound({ score, key }))
      // The key is extra information: without it the page works the same.
      .catch(() => {})
    return () => {
      current = false
    }
  }, [api, score])

  async function handleRequest(request: EditRequest) {
    if (!score) return
    playback.stop()
    waitingRun.current = null
    setStatus({ kind: 'asking' })
    setChanged(null)
    const controller = new AbortController()
    running.current = controller
    try {
      const result = await api.requestEdit(score, request, controller.signal)
      if (controller.signal.aborted) return
      setStatus({ kind: 'done', result })
      if (result.outcome === 'verified') waitingRun.current = result.run_id
      if (result.patch) setChanged(changedBars(score, result.patch))
    } catch (error) {
      if (controller.signal.aborted) return
      setStatus({ kind: 'error', message: describeError(error) })
    }
  }

  function handleCancel() {
    running.current?.abort()
    setStatus({
      kind: 'decided',
      message: 'Request cancelled. The sketch is unchanged.',
    })
  }

  /** The decision holds even if the record of it fails; the producer is told. */
  function decide(decision: Decision, message: string) {
    const runId = status.kind === 'done' ? status.result.run_id : null
    waitingRun.current = null
    setStatus({ kind: 'decided', message })
    if (!runId) return
    api.recordDecision(runId, decision).catch(() =>
      setStatus((current) =>
        current.kind === 'decided'
          ? {
              kind: 'decided',
              message: `${message} The server could not record the decision.`,
            }
          : current,
      ),
    )
  }

  function handleAccept(edited: Score) {
    playback.stop()
    onScoreChange(edited)
    decide(
      'accepted',
      'Edit accepted. It is part of the sketch and of the export.',
    )
  }

  function handleReject() {
    playback.stop()
    setChanged(null)
    decide('rejected', 'Edit rejected. The sketch is unchanged.')
  }

  function handleRegionChange(next: RegionDraft) {
    // What plays must match what is marked.
    if (playback.active?.id === 'sketch') playback.stop()
    setRegion(next)
  }

  const marked = region.trackIds.length > 0

  return (
    <section aria-labelledby="grid-heading">
      <h2 id="grid-heading">Track × bar grid</h2>
      {score ? (
        <>
          <p>
            {summarise(score)}{' '}
            {found?.score === score && <span>{describeKey(found.key)}</span>}
          </p>
          <p>
            Drag over the bars that may change, up to {MAX_REGION_BARS} bars ×{' '}
            {MAX_REGION_TRACKS} tracks in one request. Everything else is
            protected.
          </p>
          <TrackBarGrid
            score={score}
            region={region}
            changed={changed}
            onRegionChange={handleRegionChange}
          >
            {playback.active?.id === 'sketch' && (
              <Playhead getPosition={playback.getPosition} />
            )}
          </TrackBarGrid>
          {changed && <p>Green with a dot: the edit changes that bar.</p>}
          <div className="outcome-actions">
            <PlayButton
              id="sketch"
              what={marked ? 'marked bars' : 'sketch'}
              score={score}
              selection={marked ? region : undefined}
              playback={playback}
            />
            {marked ? (
              <>
                <span>
                  Marked: {count(region.endBar - region.startBar + 1, 'bar')} ×{' '}
                  {count(region.trackIds.length, 'track')}. Only these are
                  played.
                </span>
                <button
                  type="button"
                  onClick={() => handleRegionChange(emptyRegion)}
                >
                  Clear marking
                </button>
              </>
            ) : (
              <span>Plays the whole sketch. Mark bars to play only them.</span>
            )}
          </div>
          {playback.error && (
            <p role="alert">Playback failed: {playback.error}</p>
          )}
          <RequestForm
            score={score}
            region={region}
            onRegionChange={handleRegionChange}
            models={models}
            onRequest={handleRequest}
            busy={status.kind === 'asking'}
          />
          {status.kind === 'asking' && <AskingStatus onCancel={handleCancel} />}
          {status.kind === 'done' && (
            <EditOutcome
              score={score}
              result={status.result}
              changed={changed}
              modelName={
                models?.models.find(({ id }) => id === status.result.model)
                  ?.name ?? status.result.model
              }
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

function describeKey({ clear, keys }: KeyEstimate): string {
  if (keys.length === 0) return 'Key: too few notes to tell.'
  return clear
    ? `Key: probably ${keys[0]}.`
    : `Key: unclear. Closest: ${keys.join(', ')}.`
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}
