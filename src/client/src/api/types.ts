// The Score types come from the shared contract in `src/contracts/score.ts`,
// generated from `src/contracts/score.schema.json` (provisional until the
// contract workshop, #27). Import them from here, not from the contract path,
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

// Provisional too, until the workshop (#27).
import type { LockedRegion } from '../../../contracts/patch'
export type { LockedRegion }

/** What the producer asks for: one region and a request in English (FR2). */
export interface EditRequest {
  region: LockedRegion
  text: string
}

/** Response of `GET /health` on the server. */
export interface Health {
  status: 'ok'
  version: string
}
