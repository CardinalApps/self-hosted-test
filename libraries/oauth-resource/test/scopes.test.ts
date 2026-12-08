import { describe, expect, test } from '@jest/globals'

import {
  formatScope,
  hasAnyScope,
  hasScopes,
  isGrantableScope,
  isScopeToken,
  lookupScope,
  mediaServerResource,
  NOTES_RESOURCE,
  parseScope,
  scopeFamilies,
  scopeFamily,
} from '../src'

describe('parseScope', () => {
  test('splits a space-delimited scope and drops duplicates and empty tokens', () => {
    expect(parseScope('openid  notes notes')).toEqual(['openid', 'notes'])
  })

  test('treats a missing scope as none', () => {
    expect(parseScope(undefined)).toEqual([])
    expect(parseScope('')).toEqual([])
  })

  test('round-trips through formatScope', () => {
    expect(formatScope(parseScope('notes:read openid'))).toBe('notes:read openid')
  })
})

describe('isScopeToken', () => {
  test.each(['openid', 'notes', 'notes:read', 'offline_access', 'music:read'])('accepts %s', (scope) => {
    expect(isScopeToken(scope)).toBe(true)
  })

  test.each(['', 'Notes', 'notes:', ':read', 'notes:read:all', 'notes read', 'n0tes'])('refuses %j', (scope) => {
    expect(isScopeToken(scope)).toBe(false)
  })
})

describe('hasScopes', () => {
  test('requires every scope', () => {
    expect(hasScopes(['openid', 'notes:read'], ['openid', 'notes:read'])).toBe(true)
    expect(hasScopes(['openid'], ['openid', 'notes:read'])).toBe(false)
  })

  test('counts notes as including notes:read', () => {
    expect(hasScopes(['notes'], ['notes:read'])).toBe(true)
  })

  test('never counts notes:read as including notes', () => {
    expect(hasScopes(['notes:read'], ['notes'])).toBe(false)
  })

  test('gives no implication to a family the registry does not state one for', () => {
    expect(hasScopes(['music'], ['music:read'])).toBe(false)
  })

  test('is true for no required scopes', () => {
    expect(hasScopes([], [])).toBe(true)
  })
})

describe('hasAnyScope', () => {
  test('requires one of the scopes', () => {
    expect(hasAnyScope(['notes'], ['notes:read', 'notes'])).toBe(true)
    expect(hasAnyScope(['openid'], ['notes:read', 'notes'])).toBe(false)
  })

  test('applies the implications', () => {
    expect(hasAnyScope(['notes'], ['notes:read'])).toBe(true)
  })
})

describe('the registry', () => {
  test('puts identity scopes in the identity family', () => {
    expect(scopeFamily('openid')).toBe('identity')
    expect(scopeFamily('offline_access')).toBe('identity')
  })

  test('takes the family of any other scope from its prefix', () => {
    expect(scopeFamily('notes')).toBe('notes')
    expect(scopeFamily('notes:read')).toBe('notes')
    expect(scopeFamily('music:read')).toBe('music')
  })

  test('lists the non-identity families a token spans', () => {
    expect(scopeFamilies(['openid', 'notes', 'notes:read'])).toEqual(['notes'])
    expect(scopeFamilies(['openid', 'email'])).toEqual([])
  })

  test('describes a grantable scope', () => {
    expect(lookupScope('notes:read')).toEqual({
      scope: 'notes:read',
      family: 'notes',
      resource: NOTES_RESOURCE,
      status: 'grantable',
    })
    expect(isGrantableScope('notes')).toBe(true)
  })

  test('matches a reserved family by its wildcard, bare name included', () => {
    expect(lookupScope('music:read')?.status).toBe('reserved')
    expect(lookupScope('photos')?.status).toBe('reserved')
    expect(isGrantableScope('photos:write')).toBe(false)
  })

  test('opens bare music to Cardinal\'s own apps, and keeps the rest of the family reserved', () => {
    expect(lookupScope('music')).toEqual({ scope: 'music', family: 'music', resource: 'media-server', status: 'first-party' })
    expect(isGrantableScope('music')).toBe(false)
    expect(lookupScope('music:read')?.status).toBe('reserved')
  })

  test('opens bare video to Cardinal\'s own apps, and keeps the rest of the family reserved', () => {
    expect(lookupScope('video')).toEqual({ scope: 'video', family: 'video', resource: 'media-server', status: 'first-party' })
    expect(isGrantableScope('video')).toBe(false)
    expect(lookupScope('video:read')?.status).toBe('reserved')
  })

  test('knows nothing of an unregistered scope', () => {
    expect(lookupScope('pictures')).toBeUndefined()
    expect(isGrantableScope('pictures')).toBe(false)
  })

  test('names a Media Server resource by its Remote Access hostname', () => {
    expect(mediaServerResource('abc123')).toBe('https://abc123.connect.cardinalapps.host')
  })
})
