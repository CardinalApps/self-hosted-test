import { beforeEach, describe, expect, it, vi } from 'vitest'

const authAPI = vi.fn()
vi.mock('../../../../lib/auth/authAPI', () => ({ default: (...args: unknown[]) => authAPI(...args) }))
vi.mock('../../../../lib/auth/jwt', () => ({ deleteJwt: vi.fn() }))

import fetchCloudUser from './fetch'

const respond = (status: number, body: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

const run = async () => {
  const action = await fetchCloudUser()(vi.fn(), () => ({}) as never, undefined)
  return action.payload as { status: number | string, user?: Record<string, unknown> }
}

describe('fetchCloudUser', () => {
  beforeEach(() => authAPI.mockReset())

  // The auth server gives PII only to the portal and Bird's Eye View, and answers other apps with {}
  it('keeps a Cardinal-hosted app signed in when the PII answer is empty', async () => {
    authAPI.mockImplementation(async (path: string) => respond(200, path === '/user/pii' ? {} : { userId: 'u1' }))

    const result = await run()

    expect(result.status).toBe(200)
    expect(result.user).toEqual({ userId: 'u1', pii: {} })
  })

  it('still fails on a PII error', async () => {
    authAPI.mockImplementation(async (path: string) => (path === '/user/pii' ? respond(403) : respond(200, { userId: 'u1' })))

    expect((await run()).status).toBe(403)
  })
})
