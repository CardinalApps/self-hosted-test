import { describe, it, expect, beforeEach } from 'vitest'

import {
  stripPersonalAccessTokenSecret,
  takePersonalAccessTokenSecret,
  toPersonalAccessTokenList,
  toPersonalAccessTokenView,
} from './personalAccessTokens'
import type { RawPersonalAccessToken } from './personalAccessTokens'

const rawToken = (overrides: Partial<RawPersonalAccessToken> = {}): RawPersonalAccessToken => ({
  tokenId: 'pat-1',
  label: 'Sonos bridge',
  createdAt: '2026-08-01T03:00:00.000Z',
  expiresAt: '2026-09-01T03:00:00.000Z',
  lastUsedAt: '2026-08-20T11:30:00.000Z',
  ...overrides,
})

describe('toPersonalAccessTokenView', () => {
  it('carries the fields the section renders', () => {
    expect(toPersonalAccessTokenView(rawToken())).toEqual({
      tokenId: 'pat-1',
      label: 'Sonos bridge',
      createdAt: '2026-08-01T03:00:00.000Z',
      expiresAt: '2026-09-01T03:00:00.000Z',
      lastUsedAt: '2026-08-20T11:30:00.000Z',
    })
  })

  /* "Never expires" and "never used" are both null on the wire, and the rows say so in words —
     they must not arrive as an absent key the copy would read as a date. */
  it('reports a token that never expires and was never used as null', () => {
    expect(toPersonalAccessTokenView(rawToken({ expiresAt: null, lastUsedAt: undefined }))).toMatchObject({
      expiresAt: null,
      lastUsedAt: null,
    })
  })

  // Dates cross the wire as strings but the entity types them as Date, so both have to land as one
  it('reports dates as ISO strings whichever way they arrive', () => {
    const view = toPersonalAccessTokenView(rawToken({ createdAt: new Date('2026-08-01T03:00:00.000Z') }))

    expect(view.createdAt).toBe('2026-08-01T03:00:00.000Z')
    expect(toPersonalAccessTokenView(rawToken()).createdAt).toBe('2026-08-01T03:00:00.000Z')
  })

  it('reads an unparseable date as no date rather than as Invalid Date', () => {
    expect(toPersonalAccessTokenView(rawToken({ expiresAt: 'not a date' })).expiresAt).toBeNull()
  })
})

describe('toPersonalAccessTokenList', () => {
  it('keeps the order the server sorted the tokens into', () => {
    const list = toPersonalAccessTokenList([rawToken(), rawToken({ tokenId: 'pat-2' })])

    expect(list.map((token) => token.tokenId)).toEqual(['pat-1', 'pat-2'])
  })

  /* A user with no tokens is an empty list rather than an error, and a request that has not
     answered yet has no list at all — the empty state branches on one thing. */
  it('reads no tokens and no answer as the same empty list', () => {
    expect(toPersonalAccessTokenList([])).toEqual([])
    expect(toPersonalAccessTokenList(undefined)).toEqual([])
    expect(toPersonalAccessTokenList(null)).toEqual([])
  })
})

describe('stripPersonalAccessTokenSecret', () => {
  beforeEach(() => {
    takePersonalAccessTokenSecret()
  })

  /* The secret is the whole credential: the cache is persisted with the rest of the store, so what
     the create call answers with may not be what the cache keeps. */
  it('keeps the secret out of what the cache is handed', () => {
    const result = stripPersonalAccessTokenSecret({
      ...rawToken(),
      secret: 'cardinal_pat_abc123',
    }) as Record<string, unknown>

    expect(result.secret).toBeUndefined()
    expect(JSON.stringify(result)).not.toContain('cardinal_pat_abc123')
    expect(result.tokenId).toBe('pat-1')
  })

  it('hands the secret to the one render that shows it, once', () => {
    stripPersonalAccessTokenSecret({ ...rawToken(), secret: 'cardinal_pat_abc123' })

    expect(takePersonalAccessTokenSecret()).toBe('cardinal_pat_abc123')
    expect(takePersonalAccessTokenSecret()).toBeNull()
  })

  /* Every other response shape carries no secret, and a stale one left in the slot would be shown
     beside the wrong token. */
  it('has no secret to hand over for a response that carries none', () => {
    stripPersonalAccessTokenSecret({ ...rawToken(), secret: 'cardinal_pat_abc123' })
    stripPersonalAccessTokenSecret(rawToken())

    expect(takePersonalAccessTokenSecret()).toBeNull()
  })
})
