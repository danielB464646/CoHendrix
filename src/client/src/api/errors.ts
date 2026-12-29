import { ApiError } from './client'
import { ApiConfigError } from './config'

/** Why a call to the server failed, for the producer. */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail ?? `the server answered with status ${error.status}.`
  }
  if (error instanceof ApiConfigError) return error.message
  return 'the server could not be reached. Check that it is running and try again.'
}
