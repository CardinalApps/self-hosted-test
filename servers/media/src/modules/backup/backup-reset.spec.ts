import { BackupService } from './backup.service'
import { BackupsCloudError } from './backups-cloud.service'
import { BackupConfig } from './entities/backup-config.entity'

/*
 * Reset's ordering is the whole point of these: the cloud is asked to let go of the stored data
 * before this server drops the only record of what to ask about. A reset that wrote first and
 * called second would, on a network failure, leave bytes in the cloud that nothing here can name.
 */

const CLOUD_BACKUP_ID = 'cloud-backup-1'

// Every step that touches state, in the order it happened, which is what these specs read
let trail: string[]

type Harness = {
  service: BackupService,
  request: jest.Mock,
  savedOptions: Record<string, string>,
}

function makeConfig(overrides: Partial<BackupConfig> = {}): BackupConfig {
  return {
    id: 1,
    backupConfigId: 'bc-1',
    name: 'Nightly',
    encrypted: false,
    cloudBackupId: CLOUD_BACKUP_ID,
    ...overrides,
  } as BackupConfig
}

function harness(config: BackupConfig, encryptedRemaining = 0): Harness {
  const savedOptions: Record<string, string> = {}

  const backupConfigRepository = {
    findOne: jest.fn().mockResolvedValue(config),
    delete: jest.fn().mockImplementation(async () => {
      trail.push('local-delete')
      return { affected: 1 }
    }),
    countBy: jest.fn().mockResolvedValue(encryptedRemaining),
  }

  const request = jest.fn()

  const databaseService = {
    saveOption: jest.fn().mockImplementation(async (name: string, value: string) => {
      trail.push(`option:${name}`)
      savedOptions[name] = value
    }),
    getOption: jest.fn(),
  }

  const service = new BackupService(
    backupConfigRepository as never,
    {} as never,
    databaseService as never,
    { request } as never,
    {} as never,
    {} as never,
    {} as never,
  )

  return { service, request, savedOptions }
}

type CloudAnswer = { status: number, body: unknown }

// Answers the cloud calls in the order they are made, recording each one as it arrives
function cloudAnswers(answers: CloudAnswer[]) {
  let call = 0

  return async (endpoint: string, method: string): Promise<CloudAnswer> => {
    trail.push(`cloud:${method} ${endpoint}`)
    return answers[Math.min(call++, answers.length - 1)]
  }
}

beforeEach(() => {
  trail = []
})

describe('resetBackup', () => {
  it('asks the cloud to let the data go before deleting anything locally', async () => {
    const { service, request } = harness(makeConfig())

    request.mockImplementation(cloudAnswers([
      { status: 200, body: { deleteAt: '2026-09-25T00:00:00.000Z' } },
    ]))

    await service.resetBackup('bc-1')

    expect(trail).toEqual([
      `cloud:POST /backups/${CLOUD_BACKUP_ID}/schedule-deletion`,
      'local-delete',
    ])
  })

  it('reports the date the stored data is scheduled to go', async () => {
    const { service, request } = harness(makeConfig())

    request.mockImplementation(cloudAnswers([
      { status: 200, body: { deleteAt: '2026-09-25T00:00:00.000Z' } },
    ]))

    await expect(service.resetBackup('bc-1')).resolves.toEqual({
      outcome: 'scheduled',
      deleteAt: '2026-09-25T00:00:00.000Z',
    })
  })

  it('keeps the local configuration when the cloud cannot be reached', async () => {
    const { service, request } = harness(makeConfig())

    request.mockImplementation(async (endpoint: string, method: string) => {
      trail.push(`cloud:${method} ${endpoint}`)
      throw new Error('getaddrinfo ENOTFOUND')
    })

    await expect(service.resetBackup('bc-1')).rejects.toThrow()

    expect(trail).not.toContain('local-delete')
  })

  it('keeps the local configuration when the cloud refuses the call', async () => {
    const { service, request } = harness(makeConfig())

    request.mockImplementation(cloudAnswers([{ status: 500, body: { error: 'internal_error' } }]))

    await expect(service.resetBackup('bc-1')).rejects.toBeInstanceOf(BackupsCloudError)

    expect(trail).not.toContain('local-delete')
  })

  it('surfaces the refusal with the status the cloud gave it', async () => {
    const { service, request } = harness(makeConfig())

    request.mockImplementation(cloudAnswers([{ status: 503, body: { error: 'unavailable' } }]))

    await expect(service.resetBackup('bc-1')).rejects.toMatchObject({ status: 503 })
  })

  describe('a backup that never stored anything', () => {
    const neverCompleted = { status: 409, body: { error: 'never_completed' } }

    it('deletes it outright rather than scheduling a purge of nothing', async () => {
      const { service, request } = harness(makeConfig())

      request.mockImplementation(cloudAnswers([neverCompleted, { status: 200, body: {} }]))

      await service.resetBackup('bc-1')

      expect(trail).toEqual([
        `cloud:POST /backups/${CLOUD_BACKUP_ID}/schedule-deletion`,
        `cloud:DELETE /backups/${CLOUD_BACKUP_ID}`,
        'local-delete',
      ])
    })

    it('reports the removal as immediate, with no date to wait for', async () => {
      const { service, request } = harness(makeConfig())

      request.mockImplementation(cloudAnswers([neverCompleted, { status: 200, body: {} }]))

      await expect(service.resetBackup('bc-1')).resolves.toEqual({
        outcome: 'immediate',
        deleteAt: null,
      })
    })

    it('treats a backup the service has already forgotten as gone', async () => {
      const { service, request } = harness(makeConfig())

      request.mockImplementation(cloudAnswers([neverCompleted, { status: 404, body: { error: 'not_found' } }]))

      await expect(service.resetBackup('bc-1')).resolves.toMatchObject({ outcome: 'immediate' })
      expect(trail).toContain('local-delete')
    })

    it('keeps the local configuration when the outright deletion fails', async () => {
      const { service, request } = harness(makeConfig())

      request.mockImplementation(cloudAnswers([neverCompleted, { status: 500, body: { error: 'internal_error' } }]))

      await expect(service.resetBackup('bc-1')).rejects.toBeInstanceOf(BackupsCloudError)

      expect(trail).not.toContain('local-delete')
    })
  })

  it('refuses a 409 that is not the never-stored one rather than deleting anything', async () => {
    const { service, request } = harness(makeConfig())

    request.mockImplementation(cloudAnswers([{ status: 409, body: { error: 'suspended' } }]))

    await expect(service.resetBackup('bc-1')).rejects.toBeInstanceOf(BackupsCloudError)

    expect(trail).not.toContain('local-delete')
  })

  describe('an encrypted backup', () => {
    it('drops the key that opens it once no encrypted backup is left', async () => {
      const { service, request, savedOptions } = harness(makeConfig({ encrypted: true }), 0)

      request.mockImplementation(cloudAnswers([
        { status: 200, body: { deleteAt: '2026-09-25T00:00:00.000Z' } },
      ]))

      await service.resetBackup('bc-1')

      expect(savedOptions['backup_data_root_key']).toBe('')
      // Never before the local row is gone, and never before the cloud has answered
      expect(trail.indexOf('option:backup_data_root_key')).toBeGreaterThan(trail.indexOf('local-delete'))
    })

    it('keeps the key while another encrypted backup still needs it', async () => {
      const { service, request, savedOptions } = harness(makeConfig({ encrypted: true }), 1)

      request.mockImplementation(cloudAnswers([
        { status: 200, body: { deleteAt: '2026-09-25T00:00:00.000Z' } },
      ]))

      await service.resetBackup('bc-1')

      expect(savedOptions['backup_data_root_key']).toBeUndefined()
    })
  })

  it('deletes a backup that never reached the cloud without calling it', async () => {
    const { service, request } = harness(makeConfig({ cloudBackupId: undefined }))

    await expect(service.resetBackup('bc-1')).resolves.toEqual({ outcome: 'immediate', deleteAt: null })

    expect(request).not.toHaveBeenCalled()
    expect(trail).toEqual(['local-delete'])
  })
})
