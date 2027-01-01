import { describe, expect, it, vi } from 'vitest'
import {
  ACCESS_KEY_HEADER,
  ApiError,
  createApiClient,
  IMPORT_NOTICE_HEADER,
} from './client'
import { ApiConfigError, readApiConfig } from './config'
import { drumsScore } from '../test-scores'

const config = { baseUrl: 'http://api.test', accessKey: 'stub-key' }

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('readApiConfig', () => {
  it('reads the URL and key and trims a trailing slash', () => {
    expect(
      readApiConfig({ VITE_API_URL: 'http://api.test/', VITE_ACCESS_KEY: 'k' }),
    ).toEqual({ baseUrl: 'http://api.test', accessKey: 'k' })
  })

  it('fails clearly when the URL is missing', () => {
    expect(() => readApiConfig({})).toThrow(ApiConfigError)
  })
})

describe('createApiClient', () => {
  it('sends the access key to the configured server', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({ status: 'ok', version: '0.1.0' }),
    )
    const client = createApiClient({ config, fetch })

    await expect(client.getHealth()).resolves.toEqual({
      status: 'ok',
      version: '0.1.0',
    })
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('http://api.test/health')
    expect(new Headers(init?.headers).get(ACCESS_KEY_HEADER)).toBe('stub-key')
  })

  it('sends an edit request with the Score as JSON', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => jsonResponse({}))
    const client = createApiClient({ config, fetch })
    const region = {
      track_ids: ['track-0-1'] as [string],
      start_bar: 1,
      end_bar: 1,
    }

    await client.requestEdit(drumsScore, { region, text: 'busier' })

    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('http://api.test/edits')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('Content-Type')).toBe(
      'application/json',
    )
    expect(JSON.parse(init?.body as string)).toEqual({
      score: drumsScore,
      region,
      text: 'busier',
    })
  })

  it("sends the producer's decision on a run (FR18)", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () => new Response(null, { status: 204 }),
    )
    await createApiClient({ config, fetch }).recordDecision('run-1', 'accepted')

    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('http://api.test/runs/run-1/decision')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe('{"decision":"accepted"}')
  })

  it('uploads the sketch as multipart form data', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => jsonResponse({}))
    const client = createApiClient({ config, fetch })
    const file = new File(['MThd'], 'sketch.mid', { type: 'audio/midi' })

    await client.uploadSketch(file)

    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('http://api.test/sketches')
    expect(init?.method).toBe('POST')
    expect((init?.body as FormData).get('file')).toBeInstanceOf(File)
  })

  it('returns the Score with the import notice, if there is one', async () => {
    const plain = jsonResponse(drumsScore)
    const repaired = jsonResponse(drumsScore)
    repaired.headers.set(IMPORT_NOTICE_HEADER, '1 note has no end.')
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(plain)
      .mockResolvedValueOnce(repaired)
    const client = createApiClient({ config, fetch })
    const file = new File(['MThd'], 'sketch.mid')

    await expect(client.uploadSketch(file)).resolves.toEqual({
      score: drumsScore,
      notice: null,
    })
    await expect(client.uploadSketch(file)).resolves.toEqual({
      score: drumsScore,
      notice: '1 note has no end.',
    })
  })

  it('turns a rejection into an ApiError with the server reason', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({ detail: 'Not a valid MIDI file' }, 422),
    )
    const client = createApiClient({ config, fetch })

    const error = await client
      .uploadSketch(new File([''], 'bad.mid'))
      .catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 422,
      detail: 'Not a valid MIDI file',
    })
  })
})
