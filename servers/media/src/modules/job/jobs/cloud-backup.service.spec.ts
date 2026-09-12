import { Repository } from 'typeorm'

import { CloudBackupJobService, FINALIZE_ATTEMPTS } from './cloud-backup.service'
import { BackupConfig } from '../../backup/entities/backup-config.entity'
import { BackupManifestBuilder } from '../../backup/backup-manifest.builder'
import { BackupSessionClient, BackupSessionRefusedError } from '../../backup/backup-session.client'
import { OutboundRequestError } from '../../../utils/outbound'

const TRANSPORT_FAILURE = () => new OutboundRequestError(
  'PUT gateway.test/s/session-1/manifests/cloud-backup-1/snap.zst',
  'ECONNRESET',
)

function makeHarness() {
  const backupConfigRepository = { update: jest.fn(async () => ({})) }

  const manifestBuilder = {
    // eslint-disable-next-line require-yield
    entries: jest.fn(async function *() {
      return
    }),
  }

  const sessionClient = {
    putManifest: jest.fn(async () => undefined),
    commit: jest.fn(async () => undefined),
    transferredBytes: 4096,
  }

  const service = new CloudBackupJobService(
    null,
    null,
    backupConfigRepository as unknown as Repository<BackupConfig>,
    null,
    null,
    null,
    null,
    manifestBuilder as unknown as BackupManifestBuilder,
    sessionClient as unknown as BackupSessionClient,
    null,
  )

  ;(service as unknown as { run: unknown }).run = {
    config: { id: 1, backupConfigId: 'config-1', cloudBackupId: 'cloud-backup-1' },
    libraries: [],
    scope: {},
    rootKey: null,
    snapshotAt: new Date('2026-09-11T03:28:00.000Z'),
    uploadBucket: null,
  }

  return { service, sessionClient, backupConfigRepository }
}

describe('finalizing a run the network interrupted', () => {
  beforeAll(() => {
    // The backoff is real seconds in production, and nothing here is waiting for wall-clock time
    CloudBackupJobService.retryDelayMs = 0
  })

  it('puts the manifest again when the first attempt never got an answer', async () => {
    const { service, sessionClient, backupConfigRepository } = makeHarness()
    sessionClient.putManifest.mockRejectedValueOnce(TRANSPORT_FAILURE())

    await service.finalizeRun()

    expect(sessionClient.putManifest).toHaveBeenCalledTimes(2)
    expect(sessionClient.commit).toHaveBeenCalledTimes(1)
    expect(backupConfigRepository.update).toHaveBeenCalledTimes(1)
  })

  it('commits again when the commit itself never got an answer', async () => {
    const { service, sessionClient, backupConfigRepository } = makeHarness()
    sessionClient.commit.mockRejectedValueOnce(TRANSPORT_FAILURE())

    await service.finalizeRun()

    expect(sessionClient.commit).toHaveBeenCalledTimes(2)
    expect(backupConfigRepository.update).toHaveBeenCalledTimes(1)
  })

  it('treats a session the cloud has already ended as the commit that landed', async () => {
    const { service, sessionClient, backupConfigRepository } = makeHarness()
    sessionClient.commit
      .mockRejectedValueOnce(TRANSPORT_FAILURE())
      .mockRejectedValueOnce(new BackupSessionRefusedError('session_ended', 409))

    await service.finalizeRun()

    expect(sessionClient.commit).toHaveBeenCalledTimes(2)
    expect(backupConfigRepository.update).toHaveBeenCalledTimes(1)
  })

  it('gives up after a few attempts, still naming what failed and why', async () => {
    const { service, sessionClient, backupConfigRepository } = makeHarness()
    sessionClient.putManifest.mockRejectedValue(TRANSPORT_FAILURE())

    const failure = await service.finalizeRun().then(() => null, (error: Error) => error)

    expect(failure.message).toContain('PUT gateway.test/s/session-1/manifests/cloud-backup-1/snap.zst')
    expect(failure.message).toContain('ECONNRESET')
    expect(sessionClient.putManifest).toHaveBeenCalledTimes(FINALIZE_ATTEMPTS)
    expect(sessionClient.commit).not.toHaveBeenCalled()
    expect(backupConfigRepository.update).not.toHaveBeenCalled()
  })

  it('does not repeat a request the cloud answered with a refusal', async () => {
    const { service, sessionClient, backupConfigRepository } = makeHarness()
    sessionClient.commit.mockRejectedValue(new BackupSessionRefusedError('over_quota', 403))

    await expect(service.finalizeRun()).rejects.toThrow('over_quota')

    expect(sessionClient.commit).toHaveBeenCalledTimes(1)
    expect(backupConfigRepository.update).not.toHaveBeenCalled()
  })

  it('does not accept an ended session as a commit on the first attempt', async () => {
    const { service, sessionClient, backupConfigRepository } = makeHarness()
    sessionClient.commit.mockRejectedValue(new BackupSessionRefusedError('session_ended', 409))

    await expect(service.finalizeRun()).rejects.toThrow('session_ended')

    expect(sessionClient.commit).toHaveBeenCalledTimes(1)
    expect(backupConfigRepository.update).not.toHaveBeenCalled()
  })
})
