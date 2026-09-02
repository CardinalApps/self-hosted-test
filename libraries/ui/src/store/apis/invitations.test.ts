import { describe, it, expect } from 'vitest'

import {
  activeInvitationCount,
  invitationCode,
  invitationLink,
  isActiveInvitation,
  isDirectInvitation,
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

describe('isDirectInvitation', () => {
  /* A direct invitation is emailed to one account and carries neither a code nor a link, so the
     target is the only thing that tells the two kinds of row apart. */
  it('reads the target as what makes an invitation direct', () => {
    expect(isDirectInvitation(invitation({
      shortcode: undefined,
      url: undefined,
      targetPublicUserId: 'kcmrvfeahwtz',
    }))).toBe(true)
  })

  it('reads a link invitation as not direct', () => {
    expect(isDirectInvitation(invitation())).toBe(false)
    expect(isDirectInvitation(invitation({ targetPublicUserId: null }))).toBe(false)
    expect(isDirectInvitation(null)).toBe(false)
    expect(isDirectInvitation(undefined)).toBe(false)
  })
})

describe('a direct invitation row', () => {
  const direct = invitation({ shortcode: undefined, url: undefined, targetPublicUserId: 'kcmrvfeahwtz' })

  it('reports no code and no link rather than throwing', () => {
    expect(invitationCode(direct)).toBeNull()
    expect(invitationLink(direct)).toBeNull()
  })

  it('still counts towards the outstanding invitations', () => {
    expect(activeInvitationCount([direct])).toBe(1)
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
