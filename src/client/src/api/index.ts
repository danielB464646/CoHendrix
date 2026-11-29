import { createApiClient, type ApiClient } from './client'
import type { ApiEnv } from './config'
import { createExampleApiClient } from './example'

/**
 * The API client the app uses: the example client when `VITE_EXAMPLE_SCORE`
 * is `true`, otherwise the real server from `VITE_API_URL`.
 */
export function createAppApiClient(env: ApiEnv = import.meta.env): ApiClient {
  return env.VITE_EXAMPLE_SCORE === 'true'
    ? createExampleApiClient()
    : createApiClient()
}
