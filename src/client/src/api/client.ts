import { readApiConfig, type ApiConfig } from './config'
import type { Health, Score } from './types'

/**
 * Header that carries the deployment access key (NFR17). Provisional: it must
 * match the header the server checks once S1-06 (#9) adds the key check.
 */
export const ACCESS_KEY_HEADER = 'X-Access-Key'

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
  /** Uploads a `.mid` sketch to `POST /sketches` (S1-06) and returns its Score. */
  uploadSketch(file: File): Promise<Score>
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

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    config ??= readApiConfig()
    const headers = new Headers(init.headers)
    headers.set('Accept', 'application/json')
    if (config.accessKey) headers.set(ACCESS_KEY_HEADER, config.accessKey)

    const response = await doFetch(`${config.baseUrl}${path}`, {
      ...init,
      headers,
    })
    if (!response.ok) {
      throw new ApiError(response.status, await readDetail(response))
    }
    return (await response.json()) as T
  }

  return {
    mode: 'server',
    getHealth: () => request<Health>('/health'),
    uploadSketch: (file) => {
      const body = new FormData()
      body.append('file', file)
      return request<Score>('/sketches', { method: 'POST', body })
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
