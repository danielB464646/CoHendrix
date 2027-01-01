// The Score types come from the shared contract in `src/contracts/score.ts`,
// generated from `src/contracts/score.schema.json` (frozen, see
// `docs/architecture/contracts.md`). Import them from here, not from the contract path,
// so only this file changes if the contract moves.
export type {
  MidiEvent,
  MusicalTime,
  Note,
  Score,
  TempoEvent,
  TimeSignature,
  Track,
} from '../../../contracts/score'

import type { LockedRegion, Patch } from '../../../contracts/patch'
import type { Score } from '../../../contracts/score'
export type { LockedRegion, Patch }

/** What the producer asks for: one region and a request in English (FR2). */
export interface EditRequest {
  region: LockedRegion
  text: string
  /** An id from `GET /models`; the server's default without it (FR24). */
  model?: string
}

/** Response of `GET /models`: what the producer can choose from. */
export interface ModelList {
  default: string
  models: { id: string; name: string; family: string }[]
}

/** Response of `POST /keys`: one key when clear, else the closest, best first. */
export interface KeyEstimate {
  clear: boolean
  keys: string[]
}

/** One way a patch broke the protected-bars check (C1). */
export interface Violation {
  note_id: string | null
  track_id: string | null
  bar: number | null
  reason: string
}

/**
 * Response of `POST /edits`: a patch that passed the check, or the reason
 * nothing was changed. Mirrors `RecordedResult` in `cohendrix/schemas/run.py`.
 */
export interface EditResult {
  outcome: 'verified' | 'abstained'
  patch: Patch | null
  /** The sketch with the patch applied, to accept or reject as a whole. */
  score: Score | null
  check: { verdict: 'pass' | 'fail'; violations: Violation[] } | null
  reason: string | null
  model: string | null
  /** The run record (FR18), or `null` when the server does not keep one. */
  run_id: string | null
}

/** What the producer did with a verified edit. */
export type Decision = 'accepted' | 'rejected'

/** Response of `GET /health` on the server. */
export interface Health {
  status: 'ok'
  version: string
}
