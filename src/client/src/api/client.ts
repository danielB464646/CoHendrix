import { readApiConfig, type ApiConfig } from './config'
import type {
  Decision,
  EditRequest,
  EditResult,
  Health,
  KeyEstimate,
  ModelList,
  Score,
} from './types'

/**
 * Header that carries the deployment access key (NFR17). The server checks the
 * same header (`ACCESS_KEY_HEADER` in `cohendrix/api/auth.py`, S1-06).
 */
export const ACCESS_KEY_HEADER = 'X-Access-Key'

/**
 * Response header that says what the importer repaired in an upload. The server
 * sets the same header (`IMPORT_NOTICE_HEADER` in `cohendrix/api/sketches.py`).
 */
export const IMPORT_NOTICE_HEADER = 'X-Import-Notice'

/** An uploaded sketch, and what the importer had to repair in it, if anything. */
export interface UploadedSketch {
  score: Score
  notice: string | null
}

/** A request the server answered with a non-2xx status. */
export class ApiError extends Error {
  readonly status: number
  /** The reason the server gave (FastAPI's `detail`), when there is one. */
  readonly detail: string | undefined

  constructor(status: number, detail: string | undefined) {
    super(detail ?? `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

export interface ApiClient {
  /** `server` calls `VITE_API_URL`; `example` answers locally (S1-16). */
  readonly mode: 'server' | 'example'
  getHealth(): Promise<Health>
  /** Uploads a `.mid` sketch to `POST /sketches` (S1-06). */
  uploadSketch(file: File): Promise<UploadedSketch>
  /** The LLM models that can be used now, from `GET /models` (FR24). */
  listModels(): Promise<ModelList>
  /** The likely key of a sketch, from `POST /keys`. Only shown, not checked. */
  estimateKey(score: Score): Promise<KeyEstimate>
  /**
   * Asks `POST /edits` for one checked patch. Nothing is applied. Aborting the
   * signal also stops the server from calling the LLM again.
   */
  requestEdit(
    score: Score,
    request: EditRequest,
    signal?: AbortSignal,
  ): Promise<EditResult>
  /** Adds the producer's decision to a run record (FR18). */
  recordDecision(runId: string, decision: Decision): Promise<void>
  /** Turns a Score into a `.mid` file with `POST /exports` (FR20). */
  exportMidi(score: Score): Promise<Blob>
}

export interface ApiClientOptions {
  /** Defaults to the values from `readApiConfig()`. */
  config?: ApiConfig
  /** Defaults to the global `fetch`; tests pass a stub. */
  fetch?: typeof fetch
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init))
  // Read lazily, so the app still renders when the variables are missing.
  let config = options.config

  async function send(path: string, init: RequestInit): Promise<Response> {
    config ??= readApiConfig()
    const headers = new Headers(init.headers)
    if (config.accessKey) headers.set(ACCESS_KEY_HEADER, config.accessKey)

    const response = await doFetch(`${config.baseUrl}${path}`, {
      ...init,
      headers,
    })
    if (!response.ok) {
      throw new ApiError(response.status, await readDetail(response))
    }
    return response
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    return (await (await send(path, init)).json()) as T
  }

  return {
    mode: 'server',
    getHealth: () => request<Health>('/health'),
    uploadSketch: async (file) => {
      const body = new FormData()
      body.append('file', file)
      const response = await send('/sketches', { method: 'POST', body })
      return {
        score: (await response.json()) as Score,
        notice: response.headers.get(IMPORT_NOTICE_HEADER),
      }
    },
    listModels: () => request<ModelList>('/models'),
    estimateKey: (score) =>
      request<KeyEstimate>('/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(score),
      }),
    requestEdit: (score, { region, text, model }, signal) =>
      request<EditResult>('/edits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score, region, text, model }),
        signal,
      }),
    recordDecision: async (runId, decision) => {
      await send(`/runs/${runId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      })
    },
    exportMidi: async (score) => {
      const response = await send('/exports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(score),
      })
      return response.blob()
    },
  }
}

async function readDetail(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && 'detail' in body) {
      const { detail } = body
      return typeof detail === 'string' ? detail : JSON.stringify(detail)
    }
  } catch {
    // Not JSON; fall back to the status code.
  }
  return undefined
}
