import { Logger } from '@nestjs/common'

import {
  BackupSessionClient,
  MAX_PART_BYTES,
  MIN_PART_BYTES,
  SESSION_RENEW_LEAD_MS,
  UPLOAD_PART_BYTES,
  partSizes,
  refusalMessageKey,
  shouldRenewSession,
} from './backup-session.client'
import { BackupsCloudService } from './backups-cloud.service'
import { OutboundRequestError } from '../../utils/outbound'

describe('shouldRenewSession', () => {
  const now = new Date('2026-08-23T12:00:00.000Z')

  it('holds off while the token has plenty of life left', () => {
    const expiresAt = new Date(now.getTime() + SESSION_RENEW_LEAD_MS + 60_000)

    expect(shouldRenewSession(expiresAt, now)).toBe(false)
  })

  it('renews once the token is inside the lead window', () => {
    const expiresAt = new Date(now.getTime() + SESSION_RENEW_LEAD_MS - 1)

    expect(shouldRenewSession(expiresAt, now)).toBe(true)
  })

  it('renews an already expired token rather than giving up', () => {
    expect(shouldRenewSession(new Date(now.getTime() - 60_000), now)).toBe(true)
  })

  it('renews when the expiry is unusable', () => {
    expect(shouldRenewSession(new Date('nonsense'), now)).toBe(true)
  })

  it('leaves the whole lead window ahead of expiry, not after it', () => {
    expect(SESSION_RENEW_LEAD_MS).toBeGreaterThan(0)
  })
})

describe('partSizes', () => {
  it('sends a small file as one whole part', () => {
    expect(partSizes(1000)).toEqual([1000])
  })

  it('sends an empty file as a single empty part', () => {
    expect(partSizes(0)).toEqual([0])
  })

  it('splits a large file into uniform parts with a smaller remainder', () => {
    expect(partSizes(UPLOAD_PART_BYTES * 2 + 500)).toEqual([UPLOAD_PART_BYTES, UPLOAD_PART_BYTES, 500])
  })

  it('does not emit a trailing empty part when the size divides evenly', () => {
    expect(partSizes(UPLOAD_PART_BYTES * 3)).toEqual([UPLOAD_PART_BYTES, UPLOAD_PART_BYTES, UPLOAD_PART_BYTES])
  })

  it('every part but the last carries the same size', () => {
    const sizes = partSizes(UPLOAD_PART_BYTES * 4 + 7)
    const leading = sizes.slice(0, -1)

    expect(new Set(leading).size).toBe(1)
    expect(sizes.reduce((total, size) => total + size, 0)).toBe(UPLOAD_PART_BYTES * 4 + 7)
  })

  it('keeps the part size inside what the gateway and both storage backends accept', () => {
    expect(UPLOAD_PART_BYTES).toBeLessThanOrEqual(MAX_PART_BYTES)
    expect(UPLOAD_PART_BYTES).toBeGreaterThanOrEqual(MIN_PART_BYTES)
  })
})

describe('refusalMessageKey', () => {
  it('keeps the refusal reason distinguishable', () => {
    expect(refusalMessageKey('over_quota')).not.toBe(refusalMessageKey('tier_excluded'))
    expect(refusalMessageKey('over_quota')).not.toBe(refusalMessageKey('suspended'))
  })

  it('shapes the reason as a namespaced key rather than a sentence', () => {
    expect(refusalMessageKey('over_quota')).toMatch(/^[a-z0-9_.]+$/)
    expect(refusalMessageKey('over_quota')).toContain('over_quota')
  })

  it('falls back to a stable key for a reason it has never seen', () => {
    expect(refusalMessageKey(undefined)).toMatch(/^[a-z0-9_.]+$/)
  })
})

describe('a gateway request the connection loses', () => {
  const coded = (code: string, message: string) => Object.assign(new Error(message), { code })

  function makeClient(): BackupSessionClient {
    const cloud = {
      request: jest.fn(async () => ({
        status: 201,
        body: {
          sessionId: 'session-1',
          token: 'session-token-1',
          gatewayUrl: 'https://gateway.test',
          expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          maxBytes: 10 * 1024 * 1024,
        },
      })),
    }

    return new BackupSessionClient(cloud as unknown as BackupsCloudService)
  }

  let fetchSpy: jest.SpyInstance
  let logged: string[]

  beforeEach(() => {
    logged = []
    jest.spyOn(Logger, 'error').mockImplementation((message: unknown) => logged.push(String(message)) as unknown as void)
    fetchSpy = jest.spyOn(global, 'fetch' as never)
      .mockRejectedValue(Object.assign(new TypeError('fetch failed'), { cause: coded('ECONNRESET', 'socket hang up') }) as never)
  })

  afterEach(() => {
    fetchSpy.mockRestore()
    jest.restoreAllMocks()
  })

  it('raises a failure that names the request and the cause', async () => {
    const client = makeClient()
    await client.open('backup-1', 10, 1)

    const failure = await client.putManifest('manifests/backup-1/snap.zst', Buffer.from('manifest'))
      .then(() => null, (error: Error) => error)

    expect(failure).toBeInstanceOf(OutboundRequestError)
    expect(failure.message).toContain('PUT gateway.test/s/session-1/manifests/backup-1/snap.zst')
    expect(failure.message).toContain('ECONNRESET')
  })

  it('logs that same line, without the token or the query', async () => {
    const client = makeClient()
    await client.open('backup-1', 10, 1)

    await client.putManifest('manifests/backup-1/snap.zst?uploadId=secret', Buffer.from('manifest')).catch(() => null)

    const line = logged.find((entry) => entry.includes('manifests/backup-1/snap.zst'))

    expect(line).toContain('PUT gateway.test/s/session-1/manifests/backup-1/snap.zst')
    expect(line).toContain('ECONNRESET')
    expect(line).not.toContain('session-token-1')
    expect(line).not.toContain('uploadId')
  })
})
