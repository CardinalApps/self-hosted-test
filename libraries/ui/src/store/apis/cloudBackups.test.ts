import { describe, it, expect, beforeEach } from 'vitest'

import {
  firstBackupConfig,
  parseBackupsError,
  stripRecoveryKit,
  takeRecoveryKit,
  toBackupConfigView,
  toBackupStatusView,
} from './cloudBackups'
import type { RawBackupConfig, RawBackupStatus } from './cloudBackups'

const rawConfig = (overrides: Partial<RawBackupConfig> = {}): RawBackupConfig => ({
  backupConfigId: 'bc-1',
  name: 'Everything',
  target: 'cardinal',
  scheduleEvery: 1,
  scheduleUnit: 'day',
  scheduleTimeOfDay: '03:00',
  libraryIds: ['lib-1'],
  sectionMusic: true,
  sectionPhotos: false,
  encrypted: true,
  storageClass: 'standard',
  enabled: true,
  lastRunAt: '2026-08-01T03:00:00.000Z',
  nextRunAt: '2026-08-02T03:00:00.000Z',
  lastSnapshotAt: '2026-08-01T03:12:00.000Z',
  ...overrides,
})

describe('parseBackupsError', () => {
  /* The Media Server passes a cloud refusal out as its own 403 with the cloud's code intact. */
  it('reads the codes the media server passes through on its 403', () => {
    expect(parseBackupsError({
      status: 403,
      data: { statusCode: 403, message: 'Not approved yet.', code: 'service_access_required' },
    })).toMatchObject({ status: 403, code: 'service_access_required' })

    expect(parseBackupsError({
      status: 403,
      data: { statusCode: 403, message: 'Suspended.', code: 'account_suspended' },
    }).code).toBe('account_suspended')

    expect(parseBackupsError({
      status: 403,
      data: { statusCode: 403, message: 'No slots.', code: 'server_slots_exhausted' },
    }).code).toBe('server_slots_exhausted')

    expect(parseBackupsError({
      status: 403,
      data: { statusCode: 403, message: 'Sign in again.', code: 'instance_mismatch' },
    }).code).toBe('instance_mismatch')
  })

  /* The snapshot list is proxied from the Backup Server untouched, so its refusals arrive in that
     service's own shape: `refused` as the marker, with the real reason beside it. */
  it('reads a proxied backup service refusal out of its reason field', () => {
    expect(parseBackupsError({ status: 403, data: { error: 'refused', reason: 'suspended' } }).code).toBe('suspended')
    expect(parseBackupsError({ status: 403, data: { error: 'refused', reason: 'over_quota' } }).code).toBe('over_quota')
    expect(parseBackupsError({ status: 403, data: { error: 'refused', reason: 'tier_excluded' } }).code).toBe('tier_excluded')
    expect(parseBackupsError({ status: 403, data: { error: 'refused', reason: 'no_coverage' } }).code).toBe('no_coverage')
    expect(parseBackupsError({ status: 403, data: { error: 'refused', reason: 'access_denied' } }).code).toBe('access_denied')
    expect(parseBackupsError({ status: 503, data: { error: 'refused', reason: 'quota_unavailable' } })).toMatchObject({
      status: 503,
      code: 'quota_unavailable',
    })
  })

  /* Nest owns the 400 and the 409, so `error` there is the HTTP status text and never a code this
     api defines — reading it as one is exactly the mistake the trust rule exists to prevent. */
  it('does not read a Nest-owned status text as a backup code', () => {
    expect(parseBackupsError({
      status: 400,
      data: { statusCode: 400, message: 'An encrypted backup needs a passphrase.', error: 'Bad Request' },
    }).code).toBe('unknown')

    expect(parseBackupsError({
      status: 409,
      data: { statusCode: 409, message: 'This backup is already running.', error: 'Conflict' },
    }).code).toBe('unknown')
  })

  // A refusal with no reason beside it is still not a licence to read the marker itself as a code
  it('does not read the refused marker itself as a code', () => {
    expect(parseBackupsError({ status: 403, data: { error: 'refused' } }).code).toBe('unknown')
    expect(parseBackupsError({ status: 403, data: { error: 'refused', reason: 'session_revoked' } }).code).toBe('unknown')
  })

  /* The access gate reaches the browser in whichever shape the hop it failed at produced, so all
     three of them have to report as the one queue entry. */
  it('reports the access gate in every shape it arrives in', () => {
    expect(parseBackupsError({ status: 403, data: { code: 'service_access_required' } }).code).toBe('service_access_required')
    expect(parseBackupsError({
      status: 502,
      data: { message: 'Cloud IDP returned 403: service_access_required' },
    }).code).toBe('service_access_required')
    expect(parseBackupsError({ status: 403, data: 'service_access_required' }).code).toBe('service_access_required')
  })

  // Everything the Media Server could not reach the cloud for lands on its bad gateway
  it('reads an unreachable cloud off the gateway status', () => {
    expect(parseBackupsError({
      status: 502,
      data: { statusCode: 502, message: 'The backup service returned 500', error: 'Bad Gateway' },
    })).toMatchObject({ status: 502, code: 'cloud_unreachable' })
  })

  it('falls back to unknown for anything else', () => {
    expect(parseBackupsError({ status: 'FETCH_ERROR', error: 'offline' })).toMatchObject({ code: 'unknown', status: null })
    expect(parseBackupsError(undefined)).toMatchObject({ code: 'unknown', status: null })
    expect(parseBackupsError({ status: 500, data: { code: 'internal_error' } }).code).toBe('unknown')
  })
})

describe('toBackupConfigView', () => {
  it('folds the two section columns into the shape the card reads', () => {
    expect(toBackupConfigView(rawConfig()).sections).toEqual({ music: true, photos: false })
  })

  it('normalizes the absent schedule time, libraries and dates', () => {
    const view = toBackupConfigView(rawConfig({
      scheduleTimeOfDay: undefined,
      libraryIds: undefined,
      lastRunAt: undefined,
      nextRunAt: null,
      lastSnapshotAt: undefined,
    }))

    expect(view).toMatchObject({
      scheduleTimeOfDay: null,
      libraryIds: [],
      lastRunAt: null,
      nextRunAt: null,
      lastSnapshotAt: null,
    })
  })

  // Dates cross the wire as strings but the entity types them as Date, so both have to land as one
  it('reports dates as ISO strings whichever way they arrive', () => {
    const view = toBackupConfigView(rawConfig({ lastRunAt: new Date('2026-08-01T03:00:00.000Z') }))

    expect(view.lastRunAt).toBe('2026-08-01T03:00:00.000Z')
    expect(toBackupConfigView(rawConfig()).nextRunAt).toBe('2026-08-02T03:00:00.000Z')
  })

  it('carries the fields the drawers key off', () => {
    expect(toBackupConfigView(rawConfig())).toMatchObject({
      backupConfigId: 'bc-1',
      name: 'Everything',
      target: 'cardinal',
      scheduleEvery: 1,
      scheduleUnit: 'day',
      storageClass: 'standard',
      encrypted: true,
      enabled: true,
    })
  })
})

describe('firstBackupConfig', () => {
  /* "Not set up yet" is an empty list rather than an error, so the card branches on data. */
  it('reads no backup as null rather than as a failure', () => {
    expect(firstBackupConfig([])).toBeNull()
    expect(firstBackupConfig(undefined)).toBeNull()
    expect(firstBackupConfig(null)).toBeNull()
  })

  it('takes the one backup the v1 UI configures', () => {
    expect(firstBackupConfig([rawConfig(), rawConfig({ backupConfigId: 'bc-2' })])?.backupConfigId).toBe('bc-1')
  })
})

describe('stripRecoveryKit', () => {
  beforeEach(() => {
    takeRecoveryKit()
  })

  /* The kit is the whole secret: the cache is written to localStorage, so what the setup call
     answers with may not be what the cache keeps. */
  it('keeps the kit out of what the cache is handed', () => {
    const result = stripRecoveryKit({ config: rawConfig(), recoveryKit: 'a2V5' }) as Record<string, unknown>

    expect(result.recoveryKit).toBeUndefined()
    expect(JSON.stringify(result)).not.toContain('a2V5')
    expect(result.config).toMatchObject({ backupConfigId: 'bc-1' })
  })

  it('hands the kit to the one consumer that asks for it, once', () => {
    stripRecoveryKit({ config: rawConfig(), recoveryKit: 'a2V5' })

    expect(takeRecoveryKit()).toBe('a2V5')
    expect(takeRecoveryKit()).toBeNull()
  })

  it('has no kit to hand over for a backup that is not encrypted', () => {
    stripRecoveryKit({ config: rawConfig({ encrypted: false }) })

    expect(takeRecoveryKit()).toBeNull()
  })
})

describe('toBackupStatusView', () => {
  const rawStatus = (overrides: Partial<RawBackupStatus> = {}): RawBackupStatus => ({
    backupConfigId: 'bc-1',
    enabled: true,
    encrypted: true,
    storageClass: 'standard',
    lastRunAt: '2026-08-01T03:00:00.000Z',
    nextRunAt: null,
    lastSnapshotAt: null,
    currentJob: null,
    lastJob: null,
    ...overrides,
  })

  it('normalizes the dates and the absent jobs', () => {
    expect(toBackupStatusView(rawStatus())).toMatchObject({
      backupConfigId: 'bc-1',
      lastRunAt: '2026-08-01T03:00:00.000Z',
      nextRunAt: null,
      lastSnapshotAt: null,
      currentJob: null,
      lastJob: null,
    })
  })

  it('reads the root key flag through as the server sent it', () => {
    expect(toBackupStatusView(rawStatus({ rootKeyPresent: true })).rootKeyPresent).toBe(true)
    expect(toBackupStatusView(rawStatus({ rootKeyPresent: false })).rootKeyPresent).toBe(false)
  })

  /* A server too old to answer this cannot have been asked to hold a key, and asking for the
     passphrase is the safe reading of an absent answer either way. */
  it('treats a missing root key flag as no key', () => {
    expect(toBackupStatusView(rawStatus()).rootKeyPresent).toBe(false)
  })

  it('carries a running job through with its progress counts', () => {
    const view = toBackupStatusView(rawStatus({
      currentJob: {
        jobId: 'job-1',
        type: 'CLOUD_BACKUP',
        status: 'RUNNING',
        completedTasks: 3,
        totalTasks: 10,
        errorMessage: null,
        completedAt: null,
      },
    }))

    expect(view.currentJob).toMatchObject({
      jobId: 'job-1',
      type: 'CLOUD_BACKUP',
      status: 'RUNNING',
      completedTasks: 3,
      totalTasks: 10,
      completedAt: null,
    })
  })

  it('reports a finished job\'s completion as an ISO string', () => {
    const view = toBackupStatusView(rawStatus({
      lastJob: {
        jobId: 'job-0',
        type: 'CLOUD_BACKUP',
        status: 'COMPLETED',
        completedTasks: 10,
        totalTasks: 10,
        errorMessage: null,
        completedAt: new Date('2026-08-01T03:12:00.000Z'),
      },
    }))

    expect(view.lastJob?.completedAt).toBe('2026-08-01T03:12:00.000Z')
  })
})
