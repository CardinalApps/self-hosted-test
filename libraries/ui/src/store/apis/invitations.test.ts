import { describe, it, expect } from 'vitest'

import {
  INVITATION_MAX_EXPIRY_MS,
  INVITATION_MIN_EXPIRY_MS,
  activeInvitationCount,
  invitationCode,
  invitationExpiryBounds,
  invitationLink,
  invitationRefusal,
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
  url: 'https://account.cardinalapps.cloud/join/buaflq',
  shortcode: 'buaflq',
  ...overrides,
})

describe('invitationLink', () => {
  it('reads the cloud schema field', () => {
    expect(invitationLink(invitation())).toBe('https://account.cardinalapps.cloud/join/buaflq')
  })

  /* The Media Server's own invitation entity named the same value cloudLink, and the proxy may
     still hand rows over under that name. */
  it('falls back to the media server entity field', () => {
    expect(invitationLink(invitation({ url: undefined, cloudLink: 'https://account.cardinalapps.cloud/join/xyzabc' })))
      .toBe('https://account.cardinalapps.cloud/join/xyzabc')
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
     still live and still revocable. No seat is taken until they join. */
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

  // Callers without Invitations.Create get link rows with the code and link left out
  it('reads a link row without its code and link as not direct', () => {
    expect(isDirectInvitation(invitation({ shortcode: undefined, url: undefined }))).toBe(false)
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

describe('invitationRefusal', () => {
  const refusal = (status: number, data: unknown) => ({ status, data })

  it('reads a full server from its code', () => {
    expect(invitationRefusal(refusal(409, { statusCode: 409, message: 'No seat is free.', code: 'no_seats_available' })))
      .toEqual({ reason: 'no_seats_available', message: 'No seat is free.' })
  })

  // Both are 409s, so only the code tells them apart
  it('reads the daily limit from its code', () => {
    expect(invitationRefusal(refusal(409, { statusCode: 409, message: 'Try again tomorrow.', code: 'daily_invitation_limit' })).reason)
      .toBe('daily_invitation_limit')
  })

  // The cloud deliberately says nothing beyond the code
  it('reads an account that cannot be invited from its code', () => {
    expect(invitationRefusal(refusal(404, { statusCode: 404, code: 'target_unavailable' })))
      .toEqual({ reason: 'target_unavailable', message: null })
  })

  it('reads an unreachable cloud from a 503 and from a request that never landed', () => {
    expect(invitationRefusal(refusal(503, { statusCode: 503, message: 'The Cardinal cloud could not be reached.' })).reason)
      .toBe('cloud_unreachable')
    expect(invitationRefusal({ status: 'FETCH_ERROR', error: 'TypeError: Failed to fetch' }).reason)
      .toBe('cloud_unreachable')
    expect(invitationRefusal({ status: 'TIMEOUT_ERROR', error: 'timeout' }).reason)
      .toBe('cloud_unreachable')
  })

  it('reads a refused or missing invitations credential from its code', () => {
    const message = 'Create an invitation while signed in with your Cardinal account to restore it.'

    expect(invitationRefusal(refusal(400, { statusCode: 400, message, code: 'invitations_credential_refused' })))
      .toEqual({ reason: 'credential_refused', message })

    // The code decides, whatever status it rides on
    expect(invitationRefusal(refusal(502, { statusCode: 502, code: 'invitations_credential_refused' })).reason)
      .toBe('credential_refused')
  })

  /* Servers from before the code answered a refused credential with a codeless 400 whose message
     tells the owner to reconnect; the cloud's own 400s always carry a code. */
  it('falls back to reading a codeless 400 as the credential being refused', () => {
    const message = 'The invitations credential was rejected by the cloud IDP (revoked or expired). Re-connect your Cardinal account in the Admin app to invite people again.'

    expect(invitationRefusal(refusal(400, { statusCode: 400, message, error: 'Bad Request' })))
      .toEqual({ reason: 'credential_refused', message })
  })

  it('reads a sign-in from another server as needing the owner to sign in again', () => {
    expect(invitationRefusal(refusal(403, { statusCode: 403, message: 'Sign in again.', code: 'instance_mismatch' })).reason)
      .toBe('credential_refused')
  })

  // The server refuses a create made with a Cardinal account other than the one that owns it
  it('reads any other 403 as being signed in to Cardinal as the wrong account', () => {
    expect(invitationRefusal(refusal(403, {
      statusCode: 403,
      message: 'Only the owner of this server can set up invitations, and it only has to be done once.',
    })).reason).toBe('wrong_account')
  })

  it('leaves the cloud\'s coded 400s and request validation to the generic refusal', () => {
    expect(invitationRefusal(refusal(400, { statusCode: 400, message: 'The expiry is outside the permitted range.', code: 'invalid_expiry' })))
      .toEqual({ reason: 'refused', message: 'The expiry is outside the permitted range.' })

    expect(invitationRefusal(refusal(400, { statusCode: 400, message: ['role must be a string'], error: 'Bad Request' })))
      .toEqual({ reason: 'refused', message: null })
  })

  it('never throws on an error it does not recognise', () => {
    expect(invitationRefusal(undefined)).toEqual({ reason: 'refused', message: null })
    expect(invitationRefusal({ status: 'PARSING_ERROR', originalStatus: 500, data: '<html>', error: 'SyntaxError' }))
      .toEqual({ reason: 'refused', message: null })
  })
})

describe('invitationExpiryBounds', () => {
  const now = new Date('2026-11-11T10:00:30.000Z').getTime()

  /* The datetime-local input drops the seconds off its bounds, and time passes between rendering
     the form and the cloud checking the request, so the earliest offer sits clear of the floor. */
  it('offers nothing the cloud would refuse as too soon', () => {
    const { min } = invitationExpiryBounds(now)
    const truncated = new Date(min)
    truncated.setSeconds(0, 0)

    expect(truncated.getTime() - now).toBeGreaterThan(INVITATION_MIN_EXPIRY_MS)
  })

  it('offers nothing past the cloud\'s ceiling', () => {
    const { max } = invitationExpiryBounds(now)

    expect(new Date(max).getTime() - now).toBeLessThanOrEqual(INVITATION_MAX_EXPIRY_MS)
  })

  it('answers in a form any Date can read back exactly', () => {
    const { min, max } = invitationExpiryBounds(now)

    expect(new Date(min).toISOString()).toBe(min)
    expect(new Date(max).toISOString()).toBe(max)
  })
})
