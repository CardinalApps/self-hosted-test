import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
} from '@jest/globals'

import { fetchAuthAPI } from '../src/auth/edge/fetchAuthAPI'
import { fetchRemoteAccessAPI } from '../src/remote-access/edge/fetchRemoteAccessAPI'
import { fetchPopularityAPI } from '../src/popularity/edge/fetchPopularityAPI'
import { fetchIntakeAPI } from '../src/intake/edge/fetchIntakeAPI'
import { fetchUptimeAPI } from '../src/uptime/edge/fetchUptimeAPI'
import { fetchUptimeServerAPI } from '../src/uptime-server/edge/fetchUptimeServerAPI'

const realFetch = globalThis.fetch

type RefusalOptions = {
  statusText?: string,
  body: string,
}

let cloneCount = 0
let textCount = 0

/*
 * Stands in for a refused Response, counting the reads. A body may only be consumed once, and a
 * clone that is never consumed holds its connection open, so both counts are part of the contract.
 */
function stubRefusal({ statusText = 'Bad Request', body }: RefusalOptions) {
  cloneCount = 0
  textCount = 0

  const res = {
    ok: false,
    status: 400,
    statusText,
    headers: { get: () => null },
    clone: () => {
      cloneCount++
      return res
    },
    text: () => {
      textCount++
      return Promise.resolve(body)
    },
    // A real Response.json() hands back a rejected promise on an unparseable body, never a throw
    json: () => {
      try {
        return Promise.resolve(JSON.parse(body))
      } catch (error) {
        return Promise.reject(error)
      }
    },
  }

  globalThis.fetch = (() => Promise.resolve(res)) as unknown as typeof fetch
}

/*
 * Every fetcher refuses the same way, except the two intake ones, which wrap the reason so it can
 * carry a rate-limit hint alongside it.
 */
const FETCHERS = [
  { name: 'fetchAuthAPI', call: () => fetchAuthAPI('/user', 'GET', 'production'), unwrap: (reason) => reason },
  { name: 'fetchRemoteAccessAPI', call: () => fetchRemoteAccessAPI('/user', 'GET', 'production'), unwrap: (reason) => reason },
  { name: 'fetchPopularityAPI', call: () => fetchPopularityAPI('/user', 'GET', 'production'), unwrap: (reason) => reason },
  { name: 'fetchUptimeServerAPI', call: () => fetchUptimeServerAPI('/v1/internal/status', 'GET', 'production'), unwrap: (reason) => reason },
  { name: 'fetchIntakeAPI', call: () => fetchIntakeAPI('/user', 'GET', 'production'), unwrap: (reason) => reason?.message },
  { name: 'fetchUptimeAPI', call: () => fetchUptimeAPI('/uptime/health', 'GET', 'production'), unwrap: (reason) => reason?.message },
]

describe.each(FETCHERS)('$name refusals', ({ call, unwrap }) => {
  // Runs the call and hands back whatever it refused with
  async function refusalReason(): Promise<unknown> {
    try {
      await call()
      throw new Error('expected the call to reject')
    } catch (error) {
      return unwrap(error)
    }
  }

  beforeEach(() => {
    cloneCount = 0
    textCount = 0
  })

  afterEach(() => {
    globalThis.fetch = realFetch
  })

  test('refuses with the parsed body when the refusal carries JSON', async () => {
    stubRefusal({ body: JSON.stringify({ message: 'Invalid nonce.' }) })

    expect(await refusalReason()).toEqual({ message: 'Invalid nonce.' })
  })

  test('reads the body once and never clones it', async () => {
    stubRefusal({ body: JSON.stringify({ message: 'Invalid nonce.' }) })

    await refusalReason()

    expect(textCount).toBe(1)
    expect(cloneCount).toBe(0)
  })

  test('refuses with the raw body when the refusal is not JSON', async () => {
    stubRefusal({ body: 'Origin not allowed for this endpoint.' })

    expect(await refusalReason()).toBe('Origin not allowed for this endpoint.')
  })

  test('falls back to the status text when the refusal has no body', async () => {
    stubRefusal({ statusText: 'Unauthorized', body: '' })

    expect(await refusalReason()).toBe('Unauthorized')
  })

  test('falls back to the status text when the body parses to nothing', async () => {
    stubRefusal({ statusText: 'Unauthorized', body: 'null' })

    expect(await refusalReason()).toBe('Unauthorized')
  })
})
