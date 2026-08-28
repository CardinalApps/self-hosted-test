/* eslint-disable turbo/no-undeclared-env-vars -- tests drive container detection through the real env var */
import * as os from 'os'

import { TelemetryFactsService } from './telemetry-facts.service'
import {
  CensusDimension,
  CountBucket,
  DatabaseKind,
  DeploymentKind,
  GuestAccountState,
  OSFamily,
} from './types'

const RAW_ROW = {
  local_only: '3',
  cloud_linked: '1',
  guest_present: '1',
  guest_enabled: '1',
}

function createService(options: {
  databaseType?: string,
  raw?: Record<string, unknown>,
} = {}) {
  const queryBuilder = {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    getRawOne: jest.fn().mockResolvedValue(options.raw ?? RAW_ROW),
  }
  const userRepository = { createQueryBuilder: jest.fn().mockReturnValue(queryBuilder) }
  const dataSource = { options: { type: options.databaseType ?? 'better-sqlite3' } }
  const moduleRef = { get: jest.fn().mockReturnValue({ getMediaServerVersion: () => '1.2.3' }) }

  const service = new TelemetryFactsService(dataSource as never, userRepository as never, moduleRef as never)

  return { service, queryBuilder }
}

describe('TelemetryFactsService', () => {
  afterEach(() => {
    jest.restoreAllMocks()
    delete process.env.CARDINAL_CONTAINER
    delete (process as { pkg?: unknown }).pkg
  })

  it('reports the deployment shape, database and OS family as enumerated values', async () => {
    const { service } = createService({ databaseType: 'postgres' })
    process.env.CARDINAL_CONTAINER = 'true'
    jest.spyOn(os, 'platform').mockReturnValue('linux')

    const dimensions = await service.collect()

    expect(dimensions[CensusDimension.DATABASE]).toBe(DatabaseKind.POSTGRES)
    expect(dimensions[CensusDimension.DEPLOYMENT]).toBe(DeploymentKind.DOCKER)
    expect(dimensions[CensusDimension.OS_FAMILY]).toBe(OSFamily.LINUX)
    expect(dimensions[CensusDimension.MEDIA_SERVER_VERSION]).toBe('1.2.3')
  })

  it('recognises a packaged binary', async () => {
    const { service } = createService();
    (process as { pkg?: unknown }).pkg = { entrypoint: 'main.js' }

    const dimensions = await service.collect()

    expect(dimensions[CensusDimension.DEPLOYMENT]).toBe(DeploymentKind.BINARY)
    expect(dimensions[CensusDimension.DATABASE]).toBe(DatabaseKind.SQLITE)
  })

  it('falls back to a source install and an enumerated OS family', async () => {
    const { service } = createService()
    jest.spyOn(os, 'platform').mockReturnValue('freebsd')

    const dimensions = await service.collect()

    expect(dimensions[CensusDimension.DEPLOYMENT]).toBe(DeploymentKind.SOURCE)
    expect(dimensions[CensusDimension.OS_FAMILY]).toBe(OSFamily.OTHER)
  })

  it('reports the auth mix as buckets, excluding the guest account from the user counts', async () => {
    const { service } = createService()

    const dimensions = await service.collect()

    expect(dimensions[CensusDimension.LOCAL_ONLY_USERS]).toBe(CountBucket.TWO_TO_FIVE)
    expect(dimensions[CensusDimension.CLOUD_LINKED_USERS]).toBe(CountBucket.ONE)
    expect(dimensions[CensusDimension.GUEST_ACCOUNT]).toBe(GuestAccountState.ENABLED)
  })

  it('reports a disabled and an absent guest account distinctly', async () => {
    const disabled = createService({ raw: { ...RAW_ROW, guest_enabled: '0' } })
    expect((await disabled.service.collect())[CensusDimension.GUEST_ACCOUNT]).toBe(GuestAccountState.DISABLED)

    const absent = createService({ raw: { ...RAW_ROW, guest_present: '0', guest_enabled: '0' } })
    expect((await absent.service.collect())[CensusDimension.GUEST_ACCOUNT]).toBe(GuestAccountState.ABSENT)
  })

  it('copes with an empty user table, where SQL sums come back null', async () => {
    const { service } = createService({ raw: { local_only: null, cloud_linked: null, guest_present: null, guest_enabled: null } })

    const dimensions = await service.collect()

    expect(dimensions[CensusDimension.LOCAL_ONLY_USERS]).toBe(CountBucket.ZERO)
    expect(dimensions[CensusDimension.CLOUD_LINKED_USERS]).toBe(CountBucket.ZERO)
    expect(dimensions[CensusDimension.GUEST_ACCOUNT]).toBe(GuestAccountState.ABSENT)
  })

  it('never reports the per-installation instance id', async () => {
    const { service } = createService()

    const dimensions = await service.collect()

    expect(JSON.stringify(dimensions)).not.toMatch(/instance/i)
  })
})
