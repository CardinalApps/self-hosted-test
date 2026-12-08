import { describe, it, expect } from 'vitest'

import { loginArgsFor, rememberedUserFor } from './identity'

describe('loginArgsFor', () => {
  it('signs the Cardinal account in with the cloud token', () => {
    expect(loginArgsFor({ kind: 'cardinal' }, 'cloud-jwt')).toEqual({ cardinalSSOToken: 'cloud-jwt' })
  })

  it('signs Guest in by its local user id, with no token or password', () => {
    expect(loginArgsFor({ kind: 'guest', localUserId: 'local-guest' }, 'cloud-jwt')).toEqual({ userId: 'local-guest' })
  })

  it('signs a local account in with what was typed, and no cloud token', () => {
    expect(loginArgsFor({ kind: 'local', username: 'kid', password: 'pw' }, 'cloud-jwt'))
      .toEqual({ username: 'kid', password: 'pw' })
  })
})

describe('rememberedUserFor', () => {
  const linked = {
    userId: 'local-7',
    cardinalId: 'cloud-42',
    username: 'brian',
    cachedCloudUser: { publicName: 'Brian' },
  }

  // The local user's id and the cloud account's id are kept apart, each under its own IDP's name
  it('keeps both ids of a Cardinal sign-in, each where it belongs', () => {
    expect(rememberedUserFor({ kind: 'cardinal' }, linked, 5)).toEqual({
      kind: 'cardinal',
      localUserId: 'local-7',
      cloudUserId: 'cloud-42',
      name: 'Brian',
      usedAt: 5,
    })
  })

  it('keeps a local sign-in without its password', () => {
    const remembered = rememberedUserFor({ kind: 'local', username: 'kid', password: 'pw' }, { userId: 'local-9', username: 'kid' }, 5)

    expect(remembered).toEqual({ kind: 'local', localUserId: 'local-9', username: 'kid', usedAt: 5 })
    expect(JSON.stringify(remembered)).not.toContain('pw')
  })

  it('keeps Guest as Guest', () => {
    expect(rememberedUserFor({ kind: 'guest', localUserId: 'g' }, { userId: 'g', designation: 'guest_account' }, 5))
      .toEqual({ kind: 'guest', localUserId: 'g', usedAt: 5 })
  })

  it('keeps nothing for a resumed session or an unnamed user', () => {
    expect(rememberedUserFor({ kind: 'resume' }, linked)).toBeUndefined()
    expect(rememberedUserFor({ kind: 'cardinal' }, {})).toBeUndefined()
    expect(rememberedUserFor({ kind: 'cardinal' }, undefined)).toBeUndefined()
  })
})
