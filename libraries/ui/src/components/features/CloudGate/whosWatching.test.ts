import { describe, it, expect } from 'vitest'

import { continueIdentity, identityFor, whosWatchingCandidates } from './whosWatching'
import type { RememberedServerUser } from './memory'

const cardinal: RememberedServerUser = { kind: 'cardinal', localUserId: 'local-7', cloudUserId: 'cloud-42', name: 'Brian', usedAt: 3 }
const kid: RememberedServerUser = { kind: 'local', localUserId: 'local-9', username: 'kid', usedAt: 2 }
const guest: RememberedServerUser = { kind: 'guest', localUserId: 'local-guest', usedAt: 1 }

const publicUsers = { guest: { localUserId: 'local-guest' } }

describe('whosWatchingCandidates', () => {
  it('offers the Cardinal account, the local accounts used here, Guest and a sign-in, in that order', () => {
    expect(whosWatchingCandidates({
      cloudSignedIn: true,
      cloudName: 'Brian',
      remembered: [kid, cardinal, guest],
      publicUsers,
    })).toEqual([
      { kind: 'cardinal', name: 'Brian', last: false },
      { kind: 'local', localUserId: 'local-9', username: 'kid', name: undefined, last: true },
      { kind: 'guest', localUserId: 'local-guest', last: false },
      { kind: 'sign-in' },
    ])
  })

  it('marks the last one to watch here', () => {
    const [first] = whosWatchingCandidates({ cloudSignedIn: true, remembered: [cardinal], publicUsers })
    expect(first).toMatchObject({ kind: 'cardinal', last: true })

    const rows = whosWatchingCandidates({ cloudSignedIn: true, remembered: [guest, cardinal], publicUsers })
    expect(rows.find((row) => row.kind === 'guest')).toMatchObject({ last: true })
  })

  it('has no Cardinal row without a Cardinal account signed in', () => {
    const rows = whosWatchingCandidates({ cloudSignedIn: false, remembered: [cardinal], publicUsers })
    expect(rows.map((row) => row.kind)).toEqual(['guest', 'sign-in'])
  })

  // Only the server's own list says Guest is on; remembering a guest is not the same thing
  it('offers Guest only while the server lists it', () => {
    const kinds = (list?: { guest: { localUserId: string } | null } | null) =>
      whosWatchingCandidates({ cloudSignedIn: true, remembered: [guest], publicUsers: list }).map((row) => row.kind)

    expect(kinds({ guest: null })).toEqual(['cardinal', 'sign-in'])
    expect(kinds(null)).toEqual(['cardinal', 'sign-in'])
    expect(kinds(undefined)).toEqual(['cardinal', 'sign-in'])
    expect(kinds(publicUsers)).toEqual(['cardinal', 'guest', 'sign-in'])
  })
})

describe('identityFor', () => {
  it('needs nothing more for the Cardinal account or Guest', () => {
    expect(identityFor({ kind: 'cardinal', last: false })).toEqual({ kind: 'cardinal' })
    expect(identityFor({ kind: 'guest', localUserId: 'g', last: false })).toEqual({ kind: 'guest', localUserId: 'g' })
  })

  it('needs a password for a local account, remembered or not', () => {
    const remembered = { kind: 'local' as const, localUserId: 'local-9', username: 'kid', last: true }

    expect(identityFor(remembered)).toBeUndefined()
    expect(identityFor({ kind: 'sign-in' })).toBeUndefined()
    expect(identityFor(remembered, { username: 'kid', password: 'pw' })).toEqual({ kind: 'local', username: 'kid', password: 'pw' })
    expect(identityFor({ kind: 'sign-in' }, { username: 'mum', password: '' })).toEqual({ kind: 'local', username: 'mum', password: '' })
  })
})

describe('continueIdentity', () => {
  const checks = { cloudSignedIn: true, sessionLive: false }

  it('carries on a session that is still live, whoever it belongs to', () => {
    expect(continueIdentity(undefined, { ...checks, sessionLive: true })).toEqual({ kind: 'resume' })
    expect(continueIdentity(kid, { ...checks, sessionLive: true })).toEqual({ kind: 'resume' })
  })

  it('continues as the Cardinal account or Guest without asking', () => {
    expect(continueIdentity(cardinal, checks)).toEqual({ kind: 'cardinal' })
    expect(continueIdentity(guest, checks)).toEqual({ kind: 'guest', localUserId: 'local-guest' })
  })

  it('asks when the last user needs a password, or their Cardinal account is signed out', () => {
    expect(continueIdentity(kid, checks)).toBeUndefined()
    expect(continueIdentity(cardinal, { ...checks, cloudSignedIn: false })).toBeUndefined()
  })

  it('asks when nobody was remembered, unless the server predates remembering users', () => {
    expect(continueIdentity(undefined, checks)).toBeUndefined()
    expect(continueIdentity(undefined, { ...checks, assumeCardinal: true })).toEqual({ kind: 'cardinal' })
  })
})
