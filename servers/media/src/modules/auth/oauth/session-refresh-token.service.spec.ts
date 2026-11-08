import { ABSOLUTE_LIFETIME_MS, decideRefresh, REFRESH_GRACE_MS } from './session-refresh-token.service'

const NOW = new Date('2026-11-02T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000

const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs)

// A token issued an hour ago that is good for another 29 days
const live = () => ({
  createdAt: at(-60 * 60 * 1000),
  expiresAt: at(29 * DAY),
  replacedAt: null,
  revokedAt: null,
})

describe('decideRefresh', () => {
  it('rotates a live token', () => {
    expect(decideRefresh(live(), null, NOW, 30 * DAY)).toBe('rotate')
  })

  it('expires a token past its own expiry', () => {
    expect(decideRefresh({ ...live(), expiresAt: at(-1) }, null, NOW, 30 * DAY)).toBe('expired')
  })

  // The owner shortening the Session timeout reaches tokens issued under the old one
  it('expires a token older than the current idle lifetime', () => {
    expect(decideRefresh({ ...live(), createdAt: at(-2 * DAY) }, null, NOW, DAY)).toBe('expired')
  })

  it('treats a revoked token as reuse', () => {
    expect(decideRefresh({ ...live(), revokedAt: at(-1000) }, null, NOW, 30 * DAY)).toBe('reuse')
  })

  it('lets a replaced token retry within the grace period while its successor is unused', () => {
    const replaced = { ...live(), replacedAt: at(-1000) }

    expect(decideRefresh(replaced, live(), NOW, 30 * DAY)).toBe('retry')
  })

  it('treats a replaced token as reuse after the grace period', () => {
    const replaced = { ...live(), replacedAt: at(-REFRESH_GRACE_MS - 1) }

    expect(decideRefresh(replaced, live(), NOW, 30 * DAY)).toBe('reuse')
  })

  it('treats a replaced token as reuse once its successor has been used', () => {
    const replaced = { ...live(), replacedAt: at(-1000) }
    const usedSuccessor = { ...live(), replacedAt: at(-500) }

    expect(decideRefresh(replaced, usedSuccessor, NOW, 30 * DAY)).toBe('reuse')
  })

  it('treats a replaced token as reuse once its successor has been withdrawn', () => {
    const replaced = { ...live(), replacedAt: at(-1000) }
    const withdrawnSuccessor = { ...live(), revokedAt: at(-500) }

    expect(decideRefresh(replaced, withdrawnSuccessor, NOW, 30 * DAY)).toBe('reuse')
  })

  // A cloud-side ban or revocation reaches this server only when the app next trades a cloud token
  it('expires a fresh token once its family is older than the absolute lifetime', () => {
    const token = { ...live(), familyStartedAt: at(-ABSOLUTE_LIFETIME_MS - 1) }

    expect(decideRefresh(token, null, NOW, 30 * DAY)).toBe('expired')
  })

  it('rotates a token whose family is inside the absolute lifetime', () => {
    expect(decideRefresh({ ...live(), familyStartedAt: at(-ABSOLUTE_LIFETIME_MS + DAY) }, null, NOW, 30 * DAY)).toBe('rotate')
  })

  it('counts a family recorded before the absolute lifetime existed from its token', () => {
    const token = { ...live(), createdAt: at(-ABSOLUTE_LIFETIME_MS - 1), familyStartedAt: null }

    expect(decideRefresh(token, null, NOW, 30 * DAY)).toBe('expired')
  })

  it('expires a family exactly at the absolute lifetime', () => {
    expect(decideRefresh({ ...live(), familyStartedAt: at(-ABSOLUTE_LIFETIME_MS) }, null, NOW, 30 * DAY)).toBe('expired')
  })

  it('refuses a retry once the family is past the absolute lifetime', () => {
    const replaced = { ...live(), replacedAt: at(-1000), familyStartedAt: at(-ABSOLUTE_LIFETIME_MS - 1) }

    expect(decideRefresh(replaced, live(), NOW, 30 * DAY)).toBe('expired')
  })
})
