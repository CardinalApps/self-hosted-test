import { describe, it, expect } from 'vitest'

import {
  activeInvitationCount,
  invitationCode,
  invitationLink,
  isActiveInvitation,
  parseInvitationError,
} from './invitations'
import type { InvitationStatus, InvitationType } from './invitations'

const invitation = (overrides: Partial<InvitationType> = {}): InvitationType => ({
  invitationId: 'inv-1',
  role: 'member',
  status: 'active',
  expiresAt: new Date('2026-09-01T00:00:00.000Z'),
  createdAt: '2026-08-25T00:00:00.000Z',
  url: 'https://join.cardinalapps.io/bua-flq',
  shortcode: 'buaflq',
  ...overrides,
})

describe('invitationLink', () => {
  it('reads the cloud schema field', () => {
    expect(invitationLink(invitation())).toBe('https://join.cardinalapps.io/bua-flq')
  })

  /* The Media Server's own invitation entity named the same value cloudLink, and the proxy may
     still hand rows over under that name. */
  it('falls back to the media server entity field', () => {
    expect(invitationLink(invitation({ url: undefined, cloudLink: 'https://join.cardinalapps.io/xyz-abc' })))
      .toBe('https://join.cardinalapps.io/xyz-abc')
  })

  it('reports no link rather than an empty string', () => {
    expect(invitationLink(invitation({ url: undefined }))).toBeNull()
    expect(invitationLink(invitation({ url: '' }))).toBeNull()
    expect(invitationLink(null)).toBeNull()
    expect(invitationLink(undefined)).toBeNull()
  })
})

describe('invitationCode', () => {
  it('reads the cloud schema field', () => {
    expect(invitationCode(invitation())).toBe('buaflq')
  })

  it('falls back to the media server entity field', () => {
    expect(invitationCode(invitation({ shortcode: undefined, userFriendlyCode: 'xyzabc' }))).toBe('xyzabc')
  })

  it('reports no code rather than an empty string', () => {
    expect(invitationCode(invitation({ shortcode: undefined }))).toBeNull()
    expect(invitationCode(null)).toBeNull()
  })
})

describe('isActiveInvitation', () => {
  /* Bound means someone has presented the code but has not finished joining: the invitation is
     still live, still revocable, and still holds the seat. */
  it('counts a bound invitation as still outstanding', () => {
    expect(isActiveInvitation(invitation({ status: 'active' }))).toBe(true)
    expect(isActiveInvitation(invitation({ status: 'bound' }))).toBe(true)
  })

  it('does not count the terminal statuses', () => {
    const terminal: InvitationStatus[] = ['claimed', 'expired', 'revoked']

    terminal.forEach((status) => {
      expect(isActiveInvitation(invitation({ status }))).toBe(false)
    })
  })

  it('treats a missing invitation as not outstanding', () => {
    expect(isActiveInvitation(null)).toBe(false)
    expect(isActiveInvitation(undefined)).toBe(false)
  })
})

describe('activeInvitationCount', () => {
  it('counts the outstanding rows out of a full history', () => {
    expect(activeInvitationCount([
      invitation({ invitationId: 'a', status: 'active' }),
      invitation({ invitationId: 'b', status: 'bound' }),
      invitation({ invitationId: 'c', status: 'claimed' }),
      invitation({ invitationId: 'd', status: 'expired' }),
      invitation({ invitationId: 'e', status: 'revoked' }),
    ])).toBe(2)
  })

  it('reads an absent list as zero', () => {
    expect(activeInvitationCount([])).toBe(0)
    expect(activeInvitationCount(undefined)).toBe(0)
    expect(activeInvitationCount(null)).toBe(0)
  })
})

describe('parseInvitationError', () => {
  /* The owner-only refusal on the first invitation and the claimed-invitation refusal both explain
     themselves in the message, so the message is what the admin has to end up reading. */
  it('reads the status and message the server refused with', () => {
    expect(parseInvitationError({
      status: 403,
      data: { statusCode: 403, message: 'Only the server owner can create the first invitation.' },
    })).toEqual({ status: 403, message: 'Only the server owner can create the first invitation.' })

    expect(parseInvitationError({
      status: 409,
      data: { statusCode: 409, message: 'This invitation has already been claimed.' },
    })).toEqual({ status: 409, message: 'This invitation has already been claimed.' })
  })

  // Nest reports validation failures as an array of messages
  it('takes the first of a list of messages', () => {
    expect(parseInvitationError({
      status: 400,
      data: { statusCode: 400, message: ['role must be a valid role', 'expiresAt must be an ISO date'] },
    }).message).toBe('role must be a valid role')
  })

  it('reads a plain string body as the message', () => {
    expect(parseInvitationError({ status: 403, data: 'Only the server owner can do this.' }))
      .toEqual({ status: 403, message: 'Only the server owner can do this.' })
  })

  it('reports no message rather than inventing one', () => {
    expect(parseInvitationError({ status: 500, data: {} })).toEqual({ status: 500, message: null })
    expect(parseInvitationError({ status: 'FETCH_ERROR', error: 'offline' })).toEqual({ status: null, message: null })
    expect(parseInvitationError(undefined)).toEqual({ status: null, message: null })
  })
})
