import { describe, it, expect, vi } from 'vitest'

import { fetchPublicUsers, summarizePublicUsers, PUBLIC_USERS_PATH } from './publicUsers'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('summarizePublicUsers', () => {
  // The list is open to anyone who reaches the server, so nothing but Guest is taken from it.
  it('finds the Guest Account, and nobody else', () => {
    expect(summarizePublicUsers([
      { userId: 'local-1', isOwner: true, username: 'owner', cachedCloudUser: { publicName: 'Owner' } },
      { userId: 'local-2', designation: 'guest_account', isOwner: false },
      { userId: 'local-3', username: 'kid', isOwner: false },
    ])).toEqual({ guest: { localUserId: 'local-2' } })
  })

  it('reads a list without Guest as Guest being off', () => {
    expect(summarizePublicUsers([{ userId: 'local-1', isOwner: false }])).toEqual({ guest: null })
    expect(summarizePublicUsers('nonsense')).toEqual({ guest: null })
  })
})

describe('fetchPublicUsers', () => {
  it('asks the server at that origin, naming the app', async () => {
    const fetchImpl = vi.fn(async () => json([{ userId: 'g', designation: 'guest_account' }]))

    const summary = await fetchPublicUsers('https://basement.test', { app: 'cinema', fetchImpl })

    expect(summary?.guest).toEqual({ localUserId: 'g' })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://basement.test${PUBLIC_USERS_PATH}`)
    expect(new Headers(init.headers).get('cardinal-app')).toBe('cinema')
  })

  // Unknown is not the same as off: the panel must not tell someone their server has no Guest
  it('answers null when the server does not', async () => {
    expect(await fetchPublicUsers('https://a.test', { fetchImpl: async () => json({}, 500) })).toBeNull()
    expect(await fetchPublicUsers('https://a.test', { fetchImpl: async () => { throw new Error('down') } })).toBeNull()
  })

  it('gives up when asked to', async () => {
    const controller = new AbortController()
    const fetchImpl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
    }))

    const pending = fetchPublicUsers('https://a.test', { signal: controller.signal, fetchImpl })
    controller.abort()

    expect(await pending).toBeNull()
  })
})
