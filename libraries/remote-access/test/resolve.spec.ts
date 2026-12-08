import {
  DEFAULT_DIRECT_RETRY_INTERVAL_MS,
  DIRECT_PROBE_PATH,
  resolveConnection,
  shouldRetryDirect,
} from '../src/resolve'
import { ConnectionPlan, DirectCandidate } from '../src/negotiate'

const INSTANCE = 'itest-instance-1'
const LAN_URL = `https://192-168-1-40.${INSTANCE}.connect.test:3443`
const WAN_URL = `https://${INSTANCE}.connect.test:24900`
const RELAY_URL = `https://relay.example.test/relay/${INSTANCE}`

const LAN: DirectCandidate = {
  kind: 'lan',
  hostname: `192-168-1-40.${INSTANCE}.connect.test`,
  port: 3443,
  url: LAN_URL,
}

const WAN: DirectCandidate = {
  kind: 'wan',
  hostname: `${INSTANCE}.connect.test`,
  port: 24900,
  url: WAN_URL,
}

function directPlan(overrides: Partial<Extract<ConnectionPlan, { kind: 'direct' }>> = {}): ConnectionPlan {
  return {
    kind: 'direct',
    url: LAN_URL,
    candidates: [LAN, WAN],
    fallbackRelayUrl: RELAY_URL,
    ...overrides,
  }
}

// A fetch stub whose behaviour is chosen per candidate origin. A value of `ok`/`error` resolves or
// rejects immediately; `hang` never settles until its AbortSignal fires, which is what makes the
// timeout and abort paths observable.
type ProbeBehaviour = 'ok' | 'error' | 'hang' | number

function fetchProbing(behaviours: Record<string, ProbeBehaviour>): jest.Mock {
  return jest.fn((url: string, init?: RequestInit) => {
    const origin = url.replace(DIRECT_PROBE_PATH, '')
    const behaviour = behaviours[origin] ?? 'error'

    if (behaviour === 'error') return Promise.reject(new Error('ECONNREFUSED'))
    if (behaviour === 'ok' || typeof behaviour === 'number') {
      const status = behaviour === 'ok' ? 200 : behaviour
      return Promise.resolve({ ok: status >= 200 && status < 300, status })
    }

    return new Promise((_resolve, reject) => {
      const signal = init?.signal
      if (!signal) return
      if (signal.aborted) return reject(signal.reason ?? new Error('aborted'))
      signal.addEventListener('abort', () => reject(signal.reason ?? new Error('aborted')))
    })
  })
}

function asFetch(mock: jest.Mock): typeof fetch {
  return mock as unknown as typeof fetch
}

describe('resolveConnection', () => {
  it('resolves the first candidate that answers the public instance endpoint', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'ok', [WAN_URL]: 'ok' })

    const resolved = await resolveConnection(directPlan(), { fetchImpl: asFetch(probe) })

    expect(resolved).toMatchObject({ kind: 'direct', origin: LAN_URL, candidate: LAN })
    expect(probe).toHaveBeenCalledTimes(1)
    expect(probe.mock.calls[0][0]).toBe(`${LAN_URL}${DIRECT_PROBE_PATH}`)
  })

  it('walks past a candidate that cannot be reached and resolves the next one', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'error', [WAN_URL]: 'ok' })

    const resolved = await resolveConnection(directPlan(), { fetchImpl: asFetch(probe) })

    expect(resolved).toMatchObject({ kind: 'direct', origin: WAN_URL, candidate: WAN })
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('treats a non-ok probe response as a failed candidate', async () => {
    const probe = fetchProbing({ [LAN_URL]: 502, [WAN_URL]: 'ok' })

    const resolved = await resolveConnection(directPlan(), { fetchImpl: asFetch(probe) })

    expect(resolved).toMatchObject({ kind: 'direct', origin: WAN_URL })
  })

  it('probes candidates sequentially in plan order', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'error', [WAN_URL]: 'error' })

    await resolveConnection(directPlan(), { fetchImpl: asFetch(probe) })

    expect(probe.mock.calls.map((call) => call[0])).toEqual([
      `${LAN_URL}${DIRECT_PROBE_PATH}`,
      `${WAN_URL}${DIRECT_PROBE_PATH}`,
    ])
  })

  it('falls back to the relay when every direct candidate fails', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'error', [WAN_URL]: 'error' })

    const resolved = await resolveConnection(directPlan(), { fetchImpl: asFetch(probe) })

    expect(resolved).toMatchObject({ kind: 'relay', origin: RELAY_URL })
  })

  it('reports offline when every direct candidate fails and the relay path is off', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'error', [WAN_URL]: 'error' })

    const resolved = await resolveConnection(
      directPlan({ fallbackRelayUrl: null }),
      { fetchImpl: asFetch(probe) },
    )

    expect(resolved).toMatchObject({ kind: 'offline' })
  })

  it('returns the relay without probing for a relay plan', async () => {
    const probe = fetchProbing({})

    const resolved = await resolveConnection({ kind: 'relay', url: RELAY_URL }, { fetchImpl: asFetch(probe) })

    expect(resolved).toMatchObject({ kind: 'relay', origin: RELAY_URL })
    expect(probe).not.toHaveBeenCalled()
  })

  it('returns offline without probing for an offline plan', async () => {
    const probe = fetchProbing({})

    const resolved = await resolveConnection({ kind: 'offline' }, { fetchImpl: asFetch(probe) })

    expect(resolved).toMatchObject({ kind: 'offline' })
    expect(probe).not.toHaveBeenCalled()
  })

  it('stamps the result with the time the walk ran', async () => {
    const before = Date.now()
    const resolved = await resolveConnection({ kind: 'offline' })
    const after = Date.now()

    expect(resolved.attemptedAt).toBeGreaterThanOrEqual(before)
    expect(resolved.attemptedAt).toBeLessThanOrEqual(after)
  })

  it('aborts a candidate that exceeds the per-candidate timeout and moves on', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'hang', [WAN_URL]: 'ok' })

    const resolved = await resolveConnection(directPlan(), {
      fetchImpl: asFetch(probe),
      candidateTimeoutMs: 20,
    })

    expect(resolved).toMatchObject({ kind: 'direct', origin: WAN_URL })
    expect((probe.mock.calls[0][1] as RequestInit).signal!.aborted).toBe(true)
  })

  describe('local network access permission', () => {
    // A LAN probe that answers only after `delayMs`, standing in for a fetch held behind the browser's prompt
    const fetchAnsweringLanAfter = (delayMs: number): jest.Mock => jest.fn((url: string, init?: RequestInit) => {
      if (!url.startsWith(LAN_URL)) return Promise.resolve({ ok: true, status: 200 })

      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve({ ok: true, status: 200 }), delayMs)
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(timer)
          reject(init.signal?.reason ?? new Error('aborted'))
        })
      })
    })

    it('skips the LAN candidates outright when access has been denied', async () => {
      const probe = fetchProbing({ [LAN_URL]: 'ok', [WAN_URL]: 'ok' })

      const resolved = await resolveConnection(directPlan(), {
        fetchImpl: asFetch(probe),
        localNetworkAccess: async () => 'denied',
      })

      expect(resolved).toMatchObject({ kind: 'direct', origin: WAN_URL })
      expect(probe).toHaveBeenCalledTimes(1)
      expect(probe.mock.calls[0][0]).toBe(`${WAN_URL}${DIRECT_PROBE_PATH}`)
    })

    it('gives a LAN candidate the prompt budget while the browser is still asking', async () => {
      const probe = fetchAnsweringLanAfter(40)

      const resolved = await resolveConnection(directPlan(), {
        fetchImpl: asFetch(probe),
        candidateTimeoutMs: 10,
        localNetworkPromptTimeoutMs: 500,
        localNetworkAccess: async () => 'prompt',
      })

      expect(resolved).toMatchObject({ kind: 'direct', origin: LAN_URL })
      expect(probe).toHaveBeenCalledTimes(1)
    })

    it('lets a pending prompt outlive the walk deadline', async () => {
      const probe = fetchAnsweringLanAfter(40)

      const resolved = await resolveConnection(directPlan(), {
        fetchImpl: asFetch(probe),
        candidateTimeoutMs: 10,
        deadlineMs: 10,
        localNetworkPromptTimeoutMs: 500,
        localNetworkAccess: async () => 'prompt',
      })

      expect(resolved).toMatchObject({ kind: 'direct', origin: LAN_URL })
    })

    it('keeps the ordinary budget once access is granted or the browser has no such gate', async () => {
      for (const state of ['granted', 'unsupported'] as const) {
        const probe = fetchAnsweringLanAfter(40)

        const resolved = await resolveConnection(directPlan(), {
          fetchImpl: asFetch(probe),
          candidateTimeoutMs: 10,
          localNetworkPromptTimeoutMs: 500,
          localNetworkAccess: async () => state,
        })

        expect(resolved).toMatchObject({ kind: 'direct', origin: WAN_URL })
      }
    })

    it('asks about the permission once per walk, and not at all for a WAN-only plan', async () => {
      const localNetworkAccess = jest.fn(async () => 'granted' as const)
      const probe = fetchProbing({ [LAN_URL]: 'error', [WAN_URL]: 'ok' })

      await resolveConnection(directPlan({ candidates: [LAN, LAN, WAN] }), { fetchImpl: asFetch(probe), localNetworkAccess })
      expect(localNetworkAccess).toHaveBeenCalledTimes(1)

      await resolveConnection(directPlan({ candidates: [WAN] }), { fetchImpl: asFetch(probe), localNetworkAccess })
      expect(localNetworkAccess).toHaveBeenCalledTimes(1)
    })
  })

  it('stops walking once the overall deadline is spent and falls back to the relay', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'hang', [WAN_URL]: 'hang' })

    const resolved = await resolveConnection(directPlan(), {
      fetchImpl: asFetch(probe),
      candidateTimeoutMs: 5000,
      deadlineMs: 30,
    })

    expect(resolved).toMatchObject({ kind: 'relay', origin: RELAY_URL })
    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('dials nothing when the deadline is already spent', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'ok' })

    const resolved = await resolveConnection(directPlan(), { fetchImpl: asFetch(probe), deadlineMs: 0 })

    expect(resolved).toMatchObject({ kind: 'relay', origin: RELAY_URL })
    expect(probe).not.toHaveBeenCalled()
  })

  it('rejects when the caller signal is already aborted', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'ok' })
    const controller = new AbortController()
    controller.abort()

    await expect(resolveConnection(directPlan(), { fetchImpl: asFetch(probe), signal: controller.signal }))
      .rejects.toBeDefined()
    expect(probe).not.toHaveBeenCalled()
  })

  it('rejects when the caller signal aborts mid-probe', async () => {
    const probe = fetchProbing({ [LAN_URL]: 'hang', [WAN_URL]: 'ok' })
    const controller = new AbortController()
    setTimeout(() => controller.abort(), 10)

    await expect(resolveConnection(directPlan(), {
      fetchImpl: asFetch(probe),
      candidateTimeoutMs: 5000,
      signal: controller.signal,
    })).rejects.toBeDefined()

    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('re-resolves from scratch on a repeat call', async () => {
    const plan = directPlan()
    const down = fetchProbing({ [LAN_URL]: 'error', [WAN_URL]: 'error' })

    expect(await resolveConnection(plan, { fetchImpl: asFetch(down) })).toMatchObject({ kind: 'relay' })

    const up = fetchProbing({ [LAN_URL]: 'ok', [WAN_URL]: 'ok' })

    expect(await resolveConnection(plan, { fetchImpl: asFetch(up) })).toMatchObject({
      kind: 'direct',
      origin: LAN_URL,
    })
  })

  it('falls back to the global fetch when no implementation is injected', async () => {
    const original = globalThis.fetch
    const probe = fetchProbing({ [LAN_URL]: 'ok' })
    globalThis.fetch = asFetch(probe)

    try {
      const resolved = await resolveConnection(directPlan())
      expect(resolved).toMatchObject({ kind: 'direct', origin: LAN_URL })
    } finally {
      globalThis.fetch = original
    }
  })
})

describe('shouldRetryDirect', () => {
  it('retries when direct has never been attempted', () => {
    expect(shouldRetryDirect(null, 1000, 5000)).toBe(true)
    expect(shouldRetryDirect(undefined, 1000, 5000)).toBe(true)
  })

  it('holds off until the interval has elapsed', () => {
    expect(shouldRetryDirect(5000, 1000, 5500)).toBe(false)
  })

  it('retries once the interval has elapsed', () => {
    expect(shouldRetryDirect(5000, 1000, 6000)).toBe(true)
    expect(shouldRetryDirect(5000, 1000, 9000)).toBe(true)
  })

  it('uses the shared retry interval by default', () => {
    const lastAttempt = Date.now()

    expect(shouldRetryDirect(lastAttempt)).toBe(false)
    expect(shouldRetryDirect(lastAttempt - DEFAULT_DIRECT_RETRY_INTERVAL_MS)).toBe(true)
  })
})
