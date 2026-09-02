import { UptimeCloudService } from './uptime-cloud.service'
import { UptimeTokenRefresher } from './uptime-token-refresher'
import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
  fetchUptimeAPI: jest.fn(),
}))

import { fetchAuthAPI, fetchUptimeAPI } from '@cardinalapps/topology/dist/cjs'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock
const mockedFetchUptimeAPI = fetchUptimeAPI as jest.Mock

const INSTANCE_ID = 'instance-1'

const PING = {
  instanceId: INSTANCE_ID,
  serverName: 'Living Room',
  serverVersion: '1.2.3',
  pingIntervalSeconds: 60,
  gracePeriodSeconds: 300,
  recoveryEmail: true,
}

function makeDb(options: Record<string, string> = {}) {
  return {
    getOption: jest.fn(async (name: string) => options[name]),
    saveOption: jest.fn(async () => ({})),
  } as unknown as DatabaseService
}

function makeRefresher(tokens: string[] = ['access-1', 'access-2']) {
  const queue = [...tokens]
  return {
    getCurrentToken: jest.fn(async () => queue.shift() ?? 'access-last'),
    clear: jest.fn(),
    getServerTokenExpiry: jest.fn(async () => null),
  } as unknown as UptimeTokenRefresher
}

type IntakeCall = {
  endpoint: string,
  method: string,
  body: Record<string, unknown> | null,
  headers: Record<string, string>,
  returnRawResponse: boolean,
}

const fetchCalls: IntakeCall[] = []

// Stands in for the intake server at the fetcher. The handler decides the answer; every call is recorded.
function armIntake(handler: (call: IntakeCall) => { status: number, body?: unknown }): void {
  mockedFetchUptimeAPI.mockImplementation(async (
    endpoint: string,
    method: string,
    env: string,
    options: Record<string, unknown> = {},
  ) => {
    const call: IntakeCall = {
      endpoint,
      method,
      body: (options.body ?? null) as Record<string, unknown> | null,
      headers: (options.headers ?? {}) as Record<string, string>,
      returnRawResponse: options.returnRawResponse === true,
    }
    fetchCalls.push(call)

    const { status, body } = handler(call)

    return { status, json: async () => body ?? null } as unknown as Response
  })
}

beforeEach(() => {
  fetchCalls.length = 0
})

afterEach(() => {
  jest.resetAllMocks()
})

describe('UptimeCloudService', () => {
  it('states the uptime purpose when minting', async () => {
    mockedFetchAuthAPI.mockResolvedValue({ status: 201, json: async () => ({ serverToken: 'server-token' }) })
    const service = new UptimeCloudService(makeDb({ [OPTIONS.INSTANCE_ID.name]: INSTANCE_ID }), makeRefresher())

    await service.mintServerToken('cloud-jwt')

    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      '/user/server-tokens',
      'POST',
      expect.anything(),
      expect.objectContaining({ body: { instanceId: INSTANCE_ID, purpose: 'uptime' } }),
    )
  })

  it('scopes the revocation to the uptime purpose', async () => {
    mockedFetchAuthAPI.mockResolvedValue({ status: 204, json: async () => ({}) })
    const service = new UptimeCloudService(makeDb({ [OPTIONS.INSTANCE_ID.name]: INSTANCE_ID }), makeRefresher())

    await service.revokeServerToken('cloud-jwt')

    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      `/user/server-tokens/${INSTANCE_ID}?purpose=uptime`,
      'DELETE',
      expect.anything(),
      expect.anything(),
    )
  })

  it('posts the ping to the intake server with the agreed body', async () => {
    armIntake(() => ({ status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } }))
    const service = new UptimeCloudService(makeDb(), makeRefresher())

    const response = await service.ping(PING)

    expect(response.status).toEqual(202)
    expect(fetchCalls).toHaveLength(1)
    expect(fetchCalls[0].endpoint).toEqual('/uptime/ping')
    expect(fetchCalls[0].method).toEqual('POST')
    expect(fetchCalls[0].body).toEqual(PING)
  })

  it('asks for the raw response, which is what keeps a refusal readable', async () => {
    armIntake(() => ({ status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } }))
    const service = new UptimeCloudService(makeDb(), makeRefresher())

    await service.ping(PING)

    expect(fetchCalls[0].returnRawResponse).toBe(true)
  })

  it('authenticates the ping and identifies the installation', async () => {
    armIntake(() => ({ status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } }))
    const service = new UptimeCloudService(makeDb(), makeRefresher(['access-1']))

    await service.ping(PING)

    expect(fetchCalls[0].headers.Authorization).toEqual('Bearer access-1')
    expect(fetchCalls[0].headers.CardinalApp).toEqual('Media Server')
  })

  it('drops the cached access token and retries once on a 401', async () => {
    armIntake((call) => (call.headers.Authorization === 'Bearer access-1'
      ? { status: 401, body: { message: 'Expired' } }
      : { status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } }))
    const refresher = makeRefresher(['access-1', 'access-2'])
    const service = new UptimeCloudService(makeDb(), refresher)

    const response = await service.ping(PING)

    expect(refresher.clear).toHaveBeenCalledTimes(1)
    expect(fetchCalls).toHaveLength(2)
    expect(response.status).toEqual(202)
  })

  it('gives up after one retry when the second token is refused too', async () => {
    armIntake(() => ({ status: 401, body: { message: 'Expired' } }))
    const service = new UptimeCloudService(makeDb(), makeRefresher())

    const response = await service.ping(PING)

    expect(fetchCalls).toHaveLength(2)
    expect(response.status).toEqual(401)
  })

  it('hands back a 403 with its code intact', async () => {
    armIntake(() => ({ status: 403, body: { code: 'not_entitled' } }))
    const service = new UptimeCloudService(makeDb(), makeRefresher())

    const response = await service.ping(PING)

    expect(response.status).toEqual(403)
    expect(response.body).toEqual({ code: 'not_entitled' })
  })

  it('posts the pause with the instance ID', async () => {
    armIntake(() => ({ status: 204 }))
    const service = new UptimeCloudService(makeDb(), makeRefresher())

    const response = await service.pause(INSTANCE_ID)

    expect(response.status).toEqual(204)
    expect(fetchCalls[0].endpoint).toEqual('/uptime/pause')
    expect(fetchCalls[0].body).toEqual({ instanceId: INSTANCE_ID })
  })
})
