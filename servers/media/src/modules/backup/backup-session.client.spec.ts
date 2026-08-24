import {
  MAX_PART_BYTES,
  MIN_PART_BYTES,
  SESSION_RENEW_LEAD_MS,
  UPLOAD_PART_BYTES,
  partSizes,
  refusalMessageKey,
  shouldRenewSession,
} from './backup-session.client'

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
