import { SchedulerRegistry } from '@nestjs/schedule'
import { ModuleRef } from '@nestjs/core'

import { SLOW_RETRY_MS, UPTIME_PING_TIMER, UptimeService } from './uptime.service'
import { UptimeCloudError, UptimeCloudService } from './uptime-cloud.service'
import { UptimeTokenRefresher } from './uptime-token-refresher'
import { DatabaseService } from '../database/database.service'
import { EventService } from '../event/event.service'
import { SettingsService } from '../settings/settings.service'
import { SettingsEvents } from '../settings/events'
import { OPTIONS } from '../../utils/options'
import { INSTANCE_MISMATCH, SIGN_IN_AGAIN_MESSAGE, credentialKeptMessage } from '../../utils/cloudRefusal'

const INSTANCE_ID = 'instance-1'
const SERVER_TOKEN = 'server-token'

type Harness = ReturnType<typeof makeHarness>

function makeHarness(overrides: {
  options?: Record<string, string>,
  settings?: Record<string, unknown>,
} = {}) {
  const options: Record<string, unknown> = { [OPTIONS.INSTANCE_ID.name]: INSTANCE_ID, ...overrides.options }
  const settings: Record<string, unknown> = { server_name: 'Living Room', ...overrides.settings }
  const intervals = new Map<string, NodeJS.Timeout>()
  const subscribers: ((payload: { names: string[] }) => void)[] = []

  const databaseService = {
    getOption: jest.fn(async (name: string) => options[name] ?? null),
    saveOption: jest.fn(async (name: string, value: unknown) => {
      options[name] = value
      return {}
    }),
  }

  const settingsService = {
    get: jest.fn(async (_app: unknown, name: string) => settings[name] ?? null),
    set: jest.fn(async (_app: unknown, values: Record<string, unknown>) => {
      Object.assign(settings, values)
      return []
    }),
  }

  const eventService = {
    subscribePrivate: jest.fn((_instance: unknown, type: string, subscriber: (payload: { names: string[] }) => void) => {
      if (type === SettingsEvents.CHANGED) subscribers.push(subscriber)
    }),
  }

  const cloudService = {
    mintServerToken: jest.fn(async () => ({ status: 201, json: async () => ({ serverToken: SERVER_TOKEN }) }) as unknown as Response),
    revokeServerToken: jest.fn(async () => ({ status: 204, json: async () => ({}) }) as unknown as Response),
    ping: jest.fn(async (): Promise<{ status: number, body: unknown }> => ({ status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } })),
    pause: jest.fn(async (): Promise<{ status: number, body: unknown }> => ({ status: 204, body: null })),
  }

  const tokenRefresher = {
    clear: jest.fn(),
    getServerTokenExpiry: jest.fn(async () => null),
  }

  const schedulerRegistry = {
    addInterval: jest.fn((name: string, ref: NodeJS.Timeout) => intervals.set(name, ref)),
    deleteInterval: jest.fn((name: string) => {
      const ref = intervals.get(name)
      if (ref) clearInterval(ref)
      intervals.delete(name)
    }),
    doesExist: jest.fn((_type: string, name: string) => intervals.has(name)),
  }

  const moduleRef = {
    get: jest.fn(() => ({
      ensureInstanceId: jest.fn(async () => undefined),
      getMediaServerVersion: () => '1.2.3',
    })),
  }

  const service = new UptimeService(
    databaseService as unknown as DatabaseService,
    settingsService as unknown as SettingsService,
    eventService as unknown as EventService,
    cloudService as unknown as UptimeCloudService,
    tokenRefresher as unknown as UptimeTokenRefresher,
    schedulerRegistry as unknown as SchedulerRegistry,
    moduleRef as unknown as ModuleRef,
  )

  return {
    service,
    options,
    settings,
    intervals,
    databaseService,
    settingsService,
    cloudService,
    tokenRefresher,
    schedulerRegistry,
    emitSettingsChanged: (names: string[]) => subscribers.forEach((subscriber) => subscriber({ names })),
  }
}

function teardown(harness: Harness): void {
  // Also drops any pending approval retry, which would otherwise outlive the test that armed it
  harness.service.onApplicationShutdown()
  harness.intervals.forEach((ref) => clearInterval(ref))
  harness.intervals.clear()
  UptimeService.slowRetryMs = SLOW_RETRY_MS
}

// Refusal bodies the cloud IDP answers a mint with
const REFUSED_FOR_ACCESS = {
  status: 403,
  json: async () => ({ code: 'service_access_required', message: 'Not yet' }),
} as unknown as Response

async function waitFor(condition: () => boolean | Promise<boolean>, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    if (await condition()) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }

  throw new Error('Timed out waiting for the condition')
}

describe('UptimeService.enable', () => {
  let harness: Harness

  beforeEach(() => {
    harness = makeHarness()
  })

  afterEach(() => teardown(harness))

  it('stores the token, turns the setting on, starts the timer and pings once', async () => {
    await harness.service.enable('cloud-jwt')

    expect(harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name]).toEqual(SERVER_TOKEN)
    expect(harness.settings.enable_uptime).toBe(true)
    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(true)
    expect(harness.cloudService.ping).toHaveBeenCalledTimes(1)
  })

  it('saves the token before pinging, so the first ping has a credential to use', async () => {
    const order: string[] = []
    harness.databaseService.saveOption.mockImplementation(async (name: string, value: unknown) => {
      if (name === OPTIONS.UPTIME_SERVER_TOKEN.name) order.push('save-token')
      harness.options[name] = value
      return {}
    })
    harness.cloudService.ping.mockImplementation(async () => {
      order.push('ping')
      return { status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } }
    })

    await harness.service.enable('cloud-jwt')

    expect(order).toEqual(['save-token', 'ping'])
  })

  it('drops any cached access token so the new credential is used', async () => {
    await harness.service.enable('cloud-jwt')

    expect(harness.tokenRefresher.clear).toHaveBeenCalled()
  })

  it('sends the ping with the current settings', async () => {
    harness.settings.uptime_ping_interval = '5m'
    harness.settings.uptime_grace_period = '15m'
    harness.settings.uptime_recovery_email = false

    await harness.service.enable('cloud-jwt')

    expect(harness.cloudService.ping).toHaveBeenCalledWith({
      instanceId: INSTANCE_ID,
      serverName: 'Living Room',
      serverVersion: '1.2.3',
      pingIntervalSeconds: 300,
      gracePeriodSeconds: 900,
      recoveryEmail: false,
    })
  })

  /* The cloud files the account's request as it refuses, so the refusal is the queue entry: the
     setting stays on to say so, while nothing exists yet to check in with. */
  it('records the wait but stores no credential when the cloud refuses for want of access', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue(REFUSED_FOR_ACCESS)

    const error = await harness.service.enable('cloud-jwt').catch((e) => e)

    expect(error).toBeInstanceOf(UptimeCloudError)
    expect(error.status).toEqual(403)
    expect(error.code).toEqual('service_access_required')
    expect(harness.settings.enable_uptime).toBe(true)
    expect(harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name]).toBeUndefined()
    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(false)
    expect(harness.cloudService.ping).not.toHaveBeenCalled()
  })

  it('asks the owner to sign in again when the cloud refuses a sign-in that is not this server\'s', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue({
      status: 403,
      json: async () => ({ code: INSTANCE_MISMATCH, message: 'This token was not issued for this server.' }),
    } as unknown as Response)

    const error = await harness.service.enable('cloud-jwt').catch((e) => e)

    expect(error.message).toBe(SIGN_IN_AGAIN_MESSAGE)
    expect(error.code).toBe(INSTANCE_MISMATCH)
  })

  it('stores nothing at all when the refusal is not the access gate', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue({
      status: 402,
      json: async () => ({ code: 'payment_required', message: 'No' }),
    } as unknown as Response)

    const error = await harness.service.enable('cloud-jwt').catch((e) => e)

    expect(error.status).toEqual(402)
    expect(harness.settings.enable_uptime).toBeUndefined()
    expect(harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name]).toBeUndefined()
  })
})

describe('UptimeService waiting on approval', () => {
  let harness: Harness

  beforeEach(() => {
    UptimeService.slowRetryMs = 10
    harness = makeHarness()
  })

  afterEach(() => teardown(harness))

  // Nobody on this server can grant the access, so the approval only ever arrives as a later mint
  it('re-attempts the mint and takes the credential once the approval lands', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue(REFUSED_FOR_ACCESS)

    await expect(harness.service.enable('cloud-jwt')).rejects.toBeInstanceOf(UptimeCloudError)

    harness.cloudService.mintServerToken.mockResolvedValue({
      status: 201,
      json: async () => ({ serverToken: SERVER_TOKEN }),
    } as unknown as Response)

    await waitFor(() => harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name] === SERVER_TOKEN)

    expect(harness.settings.enable_uptime).toBe(true)
    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(true)
    await waitFor(() => harness.cloudService.ping.mock.calls.length === 1)
  })

  it('keeps waiting while the refusal stands', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue(REFUSED_FOR_ACCESS)

    await expect(harness.service.enable('cloud-jwt')).rejects.toBeInstanceOf(UptimeCloudError)

    await waitFor(() => harness.cloudService.mintServerToken.mock.calls.length > 2)

    expect(harness.settings.enable_uptime).toBe(true)
    expect(harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name]).toBeUndefined()
  })

  // An unreachable cloud is not an answer about this account, so the wait survives it
  it('keeps waiting when the cloud cannot be reached at all', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue(REFUSED_FOR_ACCESS)

    await expect(harness.service.enable('cloud-jwt')).rejects.toBeInstanceOf(UptimeCloudError)

    harness.cloudService.mintServerToken.mockRejectedValue(new Error('fetch failed'))
    await waitFor(() => harness.cloudService.mintServerToken.mock.calls.length > 2)

    harness.cloudService.mintServerToken.mockResolvedValue({
      status: 201,
      json: async () => ({ serverToken: SERVER_TOKEN }),
    } as unknown as Response)

    await waitFor(() => harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name] === SERVER_TOKEN)
  })

  /* The stored JWT is the admin's own, minted for minutes, and an approval takes days. A 401 is
     therefore the token going stale rather than an answer about the account, and the owner's ask
     outlives it: the setting stays on and the Admin app finishes the enable with a fresh JWT. */
  it('keeps the enable on and stops retrying when the stored token is no longer accepted', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue(REFUSED_FOR_ACCESS)

    await expect(harness.service.enable('cloud-jwt')).rejects.toBeInstanceOf(UptimeCloudError)

    const refusals = harness.cloudService.mintServerToken.mock.calls.length

    harness.cloudService.mintServerToken.mockResolvedValue({
      status: 401,
      json: async () => ({ message: 'Expired' }),
    } as unknown as Response)

    await waitFor(() => harness.cloudService.mintServerToken.mock.calls.length > refusals)

    const attempts = harness.cloudService.mintServerToken.mock.calls.length
    await new Promise((resolve) => setTimeout(resolve, 40))

    expect(harness.cloudService.mintServerToken).toHaveBeenCalledTimes(attempts)
    expect(harness.settings.enable_uptime).toBe(true)
    expect(harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name]).toBeUndefined()
    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(false)

    const status = await harness.service.getStatus()

    expect(status.awaitingAccess).toBe(true)
    expect(status.credential).toBe(false)
  })

  // An answer about the account itself is the one refusal that settles the question
  it('turns the setting back off when the cloud says the account may not use Uptime', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue(REFUSED_FOR_ACCESS)

    await expect(harness.service.enable('cloud-jwt')).rejects.toBeInstanceOf(UptimeCloudError)

    harness.cloudService.mintServerToken.mockResolvedValue({
      status: 403,
      json: async () => ({ code: 'not_entitled', message: 'No' }),
    } as unknown as Response)

    await waitFor(() => harness.settings.enable_uptime === false)

    const attempts = harness.cloudService.mintServerToken.mock.calls.length
    await new Promise((resolve) => setTimeout(resolve, 40))

    expect(harness.cloudService.mintServerToken).toHaveBeenCalledTimes(attempts)
    expect(harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name]).toBeUndefined()
  })

  it('stops waiting when the owner switches Uptime off, and asks the cloud nothing', async () => {
    harness.cloudService.mintServerToken.mockResolvedValue(REFUSED_FOR_ACCESS)

    await expect(harness.service.enable('cloud-jwt')).rejects.toBeInstanceOf(UptimeCloudError)

    const result = await harness.service.disable('cloud-jwt')
    const attempts = harness.cloudService.mintServerToken.mock.calls.length

    await new Promise((resolve) => setTimeout(resolve, 40))

    expect(harness.cloudService.mintServerToken).toHaveBeenCalledTimes(attempts)
    expect(harness.settings.enable_uptime).toBe(false)
    expect(harness.cloudService.pause).not.toHaveBeenCalled()
    expect(harness.cloudService.revokeServerToken).not.toHaveBeenCalled()
    expect(result.warnings).toEqual([])
  })
})

describe('UptimeService.disable', () => {
  let harness: Harness

  beforeEach(async () => {
    harness = makeHarness()
    await harness.service.enable('cloud-jwt')
    harness.cloudService.ping.mockClear()
  })

  afterEach(() => teardown(harness))

  it('warns that the cloud kept the credential when it refuses the revoke for want of a fresh sign-in', async () => {
    harness.cloudService.revokeServerToken.mockResolvedValue({
      status: 403,
      json: async () => ({ code: INSTANCE_MISMATCH, message: 'This token was not issued for this server.' }),
    } as unknown as Response)

    const result = await harness.service.disable('cloud-jwt')

    expect(result.warnings).toContain(credentialKeptMessage('Uptime'))
  })

  it('pauses before revoking, then forgets the credential and stops the timer', async () => {
    const order: string[] = []
    harness.cloudService.pause.mockImplementation(async () => {
      order.push('pause')
      return { status: 204, body: null }
    })
    harness.cloudService.revokeServerToken.mockImplementation(async () => {
      order.push('revoke')
      return { status: 204, json: async () => ({}) } as unknown as Response
    })

    await harness.service.disable('cloud-jwt')

    expect(order).toEqual(['pause', 'revoke'])
    expect(harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name]).toEqual('')
    expect(harness.settings.enable_uptime).toBe(false)
    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(false)
  })

  it('clears the last acknowledgement and the last error', async () => {
    await harness.databaseService.saveOption(OPTIONS.UPTIME_LAST_ACK_AT.name, '2026-01-01T00:00:00.000Z')
    await harness.databaseService.saveOption(OPTIONS.UPTIME_LAST_ERROR.name, '{"at":"x","message":"y"}')

    await harness.service.disable('cloud-jwt')

    expect(harness.options[OPTIONS.UPTIME_LAST_ACK_AT.name]).toEqual('')
    expect(harness.options[OPTIONS.UPTIME_LAST_ERROR.name]).toEqual('')
  })

  it('turns the service off locally even when the cloud is unreachable, and says so', async () => {
    harness.cloudService.pause.mockRejectedValue(new Error('socket hang up'))
    harness.cloudService.revokeServerToken.mockRejectedValue(new Error('socket hang up'))

    const result = await harness.service.disable('cloud-jwt')

    expect(result.warnings).toHaveLength(2)
    expect(harness.settings.enable_uptime).toBe(false)
    expect(harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name]).toEqual('')
    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(false)
  })

  it('warns rather than throwing when the intake server refuses the pause', async () => {
    harness.cloudService.pause.mockResolvedValue({ status: 500, body: { message: 'Down' } })

    const result = await harness.service.disable('cloud-jwt')

    expect(result.warnings).toHaveLength(1)
    expect(harness.settings.enable_uptime).toBe(false)
  })

  it('skips the revocation when there is no cloud account token to revoke with', async () => {
    const result = await harness.service.disable()

    expect(harness.cloudService.revokeServerToken).not.toHaveBeenCalled()
    expect(result.warnings).toHaveLength(0)
    expect(harness.settings.enable_uptime).toBe(false)
  })
})

describe('UptimeService pings', () => {
  let harness: Harness

  beforeEach(() => {
    harness = makeHarness({ options: { [OPTIONS.UPTIME_SERVER_TOKEN.name]: SERVER_TOKEN } })
  })

  afterEach(() => teardown(harness))

  it('records the acknowledgement and clears the last error on a 202', async () => {
    await harness.databaseService.saveOption(OPTIONS.UPTIME_LAST_ERROR.name, '{"at":"x","message":"y"}')

    await harness.service.pingNow()

    expect(harness.options[OPTIONS.UPTIME_LAST_ACK_AT.name]).toEqual('2026-01-01T00:00:00.000Z')
    expect(harness.options[OPTIONS.UPTIME_LAST_ERROR.name]).toEqual('')
  })

  it('records a 403 not_entitled as the last error and leaves the timer alone', async () => {
    await harness.service.enable('cloud-jwt')
    harness.cloudService.ping.mockResolvedValue({ status: 403, body: { code: 'not_entitled' } })

    await harness.service.pingNow()

    const recorded = JSON.parse(harness.options[OPTIONS.UPTIME_LAST_ERROR.name] as string)
    expect(recorded.message).toMatch(/access to Uptime/i)
    expect(recorded.at).toBeTruthy()
    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(true)
  })

  it.each([
    [400, 'rejected'],
    [401, 'credential'],
    [429, 'too many'],
    [503, 'returned 503'],
  ])('records a %i as the last error', async (status) => {
    harness.cloudService.ping.mockResolvedValue({ status, body: {} })

    await harness.service.pingNow()

    const recorded = JSON.parse(harness.options[OPTIONS.UPTIME_LAST_ERROR.name] as string)
    expect(recorded.message).toBeTruthy()
    expect(harness.options[OPTIONS.UPTIME_LAST_ACK_AT.name]).toBeUndefined()
  })

  it('records a network failure without throwing out of the tick', async () => {
    harness.cloudService.ping.mockRejectedValue(new Error('fetch failed'))

    await expect(harness.service.pingNow()).resolves.toBeUndefined()

    const recorded = JSON.parse(harness.options[OPTIONS.UPTIME_LAST_ERROR.name] as string)
    expect(recorded.message).toContain('fetch failed')
  })

  it('never overlaps two pings', async () => {
    let release: () => void = () => undefined
    harness.cloudService.ping.mockImplementation(() => new Promise((resolve) => {
      release = () => resolve({ status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } })
    }))

    const first = harness.service.pingNow()
    const second = harness.service.pingNow()

    // The guard is taken synchronously, but the call it guards is several awaits away
    while (!harness.cloudService.ping.mock.calls.length) {
      await new Promise((resolve) => setImmediate(resolve))
    }

    release()
    await Promise.all([first, second])

    expect(harness.cloudService.ping).toHaveBeenCalledTimes(1)
  })

  it('does nothing when no credential is stored', async () => {
    harness.options[OPTIONS.UPTIME_SERVER_TOKEN.name] = ''

    await harness.service.pingNow()

    expect(harness.cloudService.ping).not.toHaveBeenCalled()
  })
})

describe('UptimeService.isCheckInAvailable', () => {
  let harness: Harness

  afterEach(() => teardown(harness))

  it('is true once the service is on and a credential is stored', async () => {
    harness = makeHarness({
      options: { [OPTIONS.UPTIME_SERVER_TOKEN.name]: SERVER_TOKEN },
      settings: { enable_uptime: true },
    })

    expect(await harness.service.isCheckInAvailable()).toBe(true)
  })

  // A server still waiting on an approval: the owner has asked, and there is nothing to ask with
  it('is false while the setting is on but no credential has been minted', async () => {
    harness = makeHarness({ settings: { enable_uptime: true } })

    expect(await harness.service.isCheckInAvailable()).toBe(false)
  })

  it('is false when the service is off', async () => {
    harness = makeHarness({ options: { [OPTIONS.UPTIME_SERVER_TOKEN.name]: SERVER_TOKEN } })

    expect(await harness.service.isCheckInAvailable()).toBe(false)
  })
})

describe('UptimeService timer registration', () => {
  let harness: Harness

  afterEach(() => teardown(harness))

  it('starts the timer on boot when the service is on and a credential is stored', async () => {
    harness = makeHarness({
      options: { [OPTIONS.UPTIME_SERVER_TOKEN.name]: SERVER_TOKEN },
      settings: { enable_uptime: true },
    })

    await harness.service.onApplicationBootstrap()

    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(true)
  })

  /* A server left queued: the setting says the owner asked, and the cloud JWT that could ask again
     is long gone. Nothing is checked in, nothing is minted, and the setting is left alone so the
     Admin app still shows the wait. */
  it('stays idle on boot when the setting is on but no credential is stored', async () => {
    UptimeService.slowRetryMs = 10
    harness = makeHarness({ settings: { enable_uptime: true } })

    await harness.service.onApplicationBootstrap()
    await new Promise((resolve) => setTimeout(resolve, 40))

    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(false)
    expect(harness.cloudService.mintServerToken).not.toHaveBeenCalled()
    expect(harness.cloudService.ping).not.toHaveBeenCalled()
    expect(harness.settings.enable_uptime).toBe(true)
  })

  it('stays idle on boot when the service is off', async () => {
    harness = makeHarness({ options: { [OPTIONS.UPTIME_SERVER_TOKEN.name]: SERVER_TOKEN } })

    await harness.service.onApplicationBootstrap()

    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(false)
  })

  it('re-registers the timer when the ping interval setting changes', async () => {
    harness = makeHarness({
      options: { [OPTIONS.UPTIME_SERVER_TOKEN.name]: SERVER_TOKEN },
      settings: { enable_uptime: true, uptime_ping_interval: '1m' },
    })
    await harness.service.onApplicationBootstrap()
    harness.schedulerRegistry.addInterval.mockClear()

    harness.settings.uptime_ping_interval = '5m'
    harness.emitSettingsChanged(['uptime_ping_interval'])
    await new Promise((resolve) => setImmediate(resolve))

    expect(harness.schedulerRegistry.deleteInterval).toHaveBeenCalledWith(UPTIME_PING_TIMER)
    expect(harness.schedulerRegistry.addInterval).toHaveBeenCalledTimes(1)
    expect(await harness.service.getStatus()).toEqual(expect.objectContaining({ pingIntervalSeconds: 300 }))
  })

  it('ignores settings changes that are not the ping interval', async () => {
    harness = makeHarness({
      options: { [OPTIONS.UPTIME_SERVER_TOKEN.name]: SERVER_TOKEN },
      settings: { enable_uptime: true },
    })
    await harness.service.onApplicationBootstrap()
    harness.schedulerRegistry.addInterval.mockClear()

    harness.emitSettingsChanged(['server_name'])
    await new Promise((resolve) => setImmediate(resolve))

    expect(harness.schedulerRegistry.addInterval).not.toHaveBeenCalled()
  })

  it('does not start a timer on a settings change while the service is off', async () => {
    harness = makeHarness({ settings: { uptime_ping_interval: '1m' } })
    await harness.service.onApplicationBootstrap()

    harness.emitSettingsChanged(['uptime_ping_interval'])
    await new Promise((resolve) => setImmediate(resolve))

    expect(harness.intervals.has(UPTIME_PING_TIMER)).toBe(false)
  })
})

describe('UptimeService.getStatus', () => {
  let harness: Harness

  afterEach(() => teardown(harness))

  it('reports the defaults on a server that has never enabled it', async () => {
    harness = makeHarness()

    await expect(harness.service.getStatus()).resolves.toEqual({
      enabled: false,
      credential: false,
      awaitingAccess: false,
      lastAcknowledgedAt: null,
      lastError: null,
      nextPingAt: null,
      pingIntervalSeconds: 60,
      gracePeriodSeconds: 300,
      recoveryEmail: true,
      tokenExpiresAt: null,
    })
  })

  // The switch is on and there is nothing to check in with: the state the Admin app finishes from
  it('reports a server that is on with no credential as awaiting access', async () => {
    harness = makeHarness({ settings: { enable_uptime: true } })

    const status = await harness.service.getStatus()

    expect(status.enabled).toBe(true)
    expect(status.credential).toBe(false)
    expect(status.awaitingAccess).toBe(true)
  })

  it('reports the last acknowledgement, the last error and the next ping', async () => {
    harness = makeHarness({
      options: { [OPTIONS.UPTIME_SERVER_TOKEN.name]: SERVER_TOKEN },
      settings: { enable_uptime: true, uptime_ping_interval: '2m', uptime_grace_period: '10m', uptime_recovery_email: false },
    })
    harness.tokenRefresher.getServerTokenExpiry.mockResolvedValue(new Date('2027-01-01T00:00:00.000Z'))

    await harness.service.onApplicationBootstrap()
    await harness.service.pingNow()

    const status = await harness.service.getStatus()

    expect(status.enabled).toBe(true)
    expect(status.credential).toBe(true)
    expect(status.awaitingAccess).toBe(false)
    expect(status.lastAcknowledgedAt).toEqual('2026-01-01T00:00:00.000Z')
    expect(status.lastError).toBeNull()
    expect(status.pingIntervalSeconds).toEqual(120)
    expect(status.gracePeriodSeconds).toEqual(600)
    expect(status.recoveryEmail).toBe(false)
    expect(status.tokenExpiresAt).toEqual('2027-01-01T00:00:00.000Z')
    expect(new Date(status.nextPingAt!).getTime()).toBeGreaterThan(Date.now())
  })

  it('reads a stored last error back as an object', async () => {
    harness = makeHarness({
      options: { [OPTIONS.UPTIME_LAST_ERROR.name]: JSON.stringify({ at: '2026-01-01T00:00:00.000Z', message: 'Nope' }) },
    })

    const status = await harness.service.getStatus()

    expect(status.lastError).toEqual({ at: '2026-01-01T00:00:00.000Z', message: 'Nope' })
  })

  it('treats an unreadable last error row as no error', async () => {
    harness = makeHarness({ options: { [OPTIONS.UPTIME_LAST_ERROR.name]: 'not json' } })

    await expect(harness.service.getStatus()).resolves.toEqual(expect.objectContaining({ lastError: null }))
  })
})
