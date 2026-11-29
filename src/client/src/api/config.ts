export interface ApiConfig {
  /** Server base URL without a trailing slash, e.g. `http://localhost:8000`. */
  baseUrl: string
  /** Deployment access key (NFR17), or `undefined` when none is set. */
  accessKey: string | undefined
}

/** The environment variables the client reads (see the README). */
export interface ApiEnv {
  VITE_API_URL?: string
  VITE_ACCESS_KEY?: string
  /** `true` answers uploads with an example Score instead of the server. */
  VITE_EXAMPLE_SCORE?: string
}

export class ApiConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ApiConfigError'
  }
}

/** Reads the server URL and access key from Vite's environment variables. */
export function readApiConfig(env: ApiEnv = import.meta.env): ApiConfig {
  const baseUrl = env.VITE_API_URL?.trim()
  if (!baseUrl) {
    throw new ApiConfigError(
      'VITE_API_URL is not set. Copy src/client/.env.example to .env.local and set it.',
    )
  }
  const accessKey = env.VITE_ACCESS_KEY?.trim() || undefined
  return { baseUrl: baseUrl.replace(/\/+$/, ''), accessKey }
}
