import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { fetchOwnPublicUserId, hasCloudSession, isPublicUserId, searchPublicProfiles } from './publicProfiles'
import { CLOUD_USER_JWT_LOCALSTORAGE_KEY } from './jwt'

const profile = (publicUserId: string, publicName: string) => ({ publicUserId, publicName })

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const signIn = () => localStorage.setItem(CLOUD_USER_JWT_LOCALSTORAGE_KEY, 'a.cloud.jwt')

// A structurally real cloud token for one account; `issued` tells two tokens for it apart
const signInAs = (sub: string, issued = 0) => {
  const encode = (obj: Record<string, unknown>) => btoa(JSON.stringify(obj)).replace(/=+$/, '')
  localStorage.setItem(
    CLOUD_USER_JWT_LOCALSTORAGE_KEY,
    `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub, iat: issued })}.signature`,
  )
}

// The query string the one fetch was made with
const searchedWith = (fetchMock: ReturnType<typeof vi.fn>): URLSearchParams => {
  return new URL(fetchMock.mock.calls[0][0] as string).searchParams
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('hasCloudSession', () => {
  it('reads the stored cloud token as the session', () => {
    expect(hasCloudSession()).toBe(false)
    signIn()
    expect(hasCloudSession()).toBe(true)
  })
})

describe('isPublicUserId', () => {
  it('reads an identifier in any of the forms people pass it around in', () => {
    expect(isPublicUserId('kcmr-vfea-hwtz')).toBe(true)
    expect(isPublicUserId('KCMRVFEAHWTZ')).toBe(true)
    expect(isPublicUserId('kcmr vfea hwtz')).toBe(true)
  })

  it('reads anything else as a name', () => {
    expect(isPublicUserId('Ada')).toBe(false)
    expect(isPublicUserId('kcmrvfeahwt')).toBe(false)
    expect(isPublicUserId('kcmr-vfea-hwt9')).toBe(false)
    expect(isPublicUserId('')).toBe(false)
    expect(isPublicUserId(null)).toBe(false)
  })
})

describe('searchPublicProfiles', () => {
  it('searches by name and returns the profiles', async () => {
    signIn()
    const fetchMock = vi.fn(async () => jsonResponse(200, [profile('kcmrvfeahwtz', 'Ada')]))
    vi.stubGlobal('fetch', fetchMock)

    const result = await searchPublicProfiles({ name: 'Ada', instanceId: 'instance-1' })

    expect(result).toEqual({ profiles: [profile('kcmrvfeahwtz', 'Ada')], failure: null })

    const params = searchedWith(fetchMock)
    expect(params.get('name')).toBe('Ada')
    expect(params.get('instanceId')).toBe('instance-1')
    expect(params.get('publicUserId')).toBeNull()
  })

  it('looks a public identifier up instead of searching by name', async () => {
    signIn()
    const fetchMock = vi.fn(async () => jsonResponse(200, [profile('kcmrvfeahwtz', 'Ada')]))
    vi.stubGlobal('fetch', fetchMock)

    await searchPublicProfiles({ publicUserId: 'kcmr-vfea-hwtz', instanceId: 'instance-1' })

    const params = searchedWith(fetchMock)
    // The hyphenated display form is what people paste, and the cloud accepts it as given
    expect(params.get('publicUserId')).toBe('kcmr-vfea-hwtz')
    expect(params.get('name')).toBeNull()
  })

  /* Every keystroke under the minimum would spend a search out of a budget of fifteen per five
     minutes, so nothing leaves the browser until the term is worth a search. */
  it('does not call the cloud for a term below the minimum', async () => {
    signIn()
    const fetchMock = vi.fn(async () => jsonResponse(200, []))
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchPublicProfiles({ name: 'A', instanceId: 'instance-1' }))
      .resolves.toEqual({ profiles: [], failure: null })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not call the cloud without an instance, without a term, or with both terms', async () => {
    signIn()
    const fetchMock = vi.fn(async () => jsonResponse(200, []))
    vi.stubGlobal('fetch', fetchMock)

    await searchPublicProfiles({ name: 'Ada' })
    await searchPublicProfiles({ instanceId: 'instance-1' })
    await searchPublicProfiles({ name: 'Ada', publicUserId: 'kcmrvfeahwtz', instanceId: 'instance-1' })

    expect(fetchMock).not.toHaveBeenCalled()
  })

  // An admin signed in only to this server has no cloud account to search with
  it('reports a missing cloud session rather than calling the cloud', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, []))
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchPublicProfiles({ name: 'Ada', instanceId: 'instance-1' }))
      .resolves.toEqual({ profiles: [], failure: 'signed_out' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports the search limit rather than throwing', async () => {
    signIn()
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(429, { code: 'search_limit' })))

    await expect(searchPublicProfiles({ name: 'Ada', instanceId: 'instance-1' }))
      .resolves.toEqual({ profiles: [], failure: 'search_limit' })
  })

  it('reports an unreachable cloud rather than throwing', async () => {
    signIn()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))

    await expect(searchPublicProfiles({ name: 'Ada', instanceId: 'instance-1' }))
      .resolves.toEqual({ profiles: [], failure: 'unavailable' })

    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(500, { message: 'boom' })))

    await expect(searchPublicProfiles({ name: 'Ada', instanceId: 'instance-1' }))
      .resolves.toEqual({ profiles: [], failure: 'unavailable' })
  })

  // Refused terms are this code's own bug; there is nothing an admin can do about them
  it('reads refused terms as no results', async () => {
    signIn()
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(400, { code: 'invalid_search_terms' })))

    await expect(searchPublicProfiles({ name: 'Ada', instanceId: 'instance-1' }))
      .resolves.toEqual({ profiles: [], failure: null })
  })

  it('reads a body that is not a list of profiles as no results', async () => {
    signIn()
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { nope: true })))

    await expect(searchPublicProfiles({ name: 'Ada', instanceId: 'instance-1' }))
      .resolves.toEqual({ profiles: [], failure: null })
  })
})

/* Order matters here: the id caches for the session once fetched, so the signed-out and
   failed-fetch cases (which must not cache) run before the success case. */
describe('fetchOwnPublicUserId', () => {
  it('answers null without a request when signed out', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchOwnPublicUserId()).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers null when the fetch fails, without caching', async () => {
    signIn()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))

    await expect(fetchOwnPublicUserId()).resolves.toBeNull()
  })

  it('reads the id off the account and caches it for the session', async () => {
    signIn()
    const fetchMock = vi.fn(async () => jsonResponse(200, { userId: 'u-1', publicUserId: 'kcmrvfeahwtz' }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchOwnPublicUserId()).resolves.toBe('kcmrvfeahwtz')
    await expect(fetchOwnPublicUserId()).resolves.toBe('kcmrvfeahwtz')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  // A refreshed token is the same account, and the id it already fetched still holds
  it('keeps the cached id across a refresh of the same account\'s token', async () => {
    signInAs('account-a', 1)
    const fetchMock = vi.fn(async () => jsonResponse(200, { publicUserId: 'aaaaaaaaaaaa' }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchOwnPublicUserId()).resolves.toBe('aaaaaaaaaaaa')

    signInAs('account-a', 2)

    await expect(fetchOwnPublicUserId()).resolves.toBe('aaaaaaaaaaaa')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  /* Switching Cardinal accounts in the same tab must not leave the first account's id behind:
     the second account's own row would then be offered as an invitation target. */
  it('fetches the id again for a different account', async () => {
    signInAs('account-a')
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { publicUserId: 'aaaaaaaaaaaa' })))
    await expect(fetchOwnPublicUserId()).resolves.toBe('aaaaaaaaaaaa')

    signInAs('account-b')
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { publicUserId: 'bbbbbbbbbbbb' })))
    await expect(fetchOwnPublicUserId()).resolves.toBe('bbbbbbbbbbbb')
  })

  it('forgets the id on sign-out', async () => {
    signInAs('account-c')
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { publicUserId: 'cccccccccccc' })))
    await expect(fetchOwnPublicUserId()).resolves.toBe('cccccccccccc')

    localStorage.clear()

    await expect(fetchOwnPublicUserId()).resolves.toBeNull()
  })
})
