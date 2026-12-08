// @vitest-environment-options { "url": "http://192.168.2.236:3090/admin" }
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const realNodeEnv = process.env.NODE_ENV

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  process.env.NODE_ENV = realNodeEnv
})

describe('a dev build opened by the dev machine\'s LAN address', () => {
  it('reaches the Media Server and the cloud services on that address', async () => {
    process.env.NODE_ENV = 'development'

    const env = await import('./env')

    expect(env.MEDIA_SERVER_HOST).toBe('http://192.168.2.236:3080')
    expect(env.CLOUD_AUTH_HOST).toBe('http://192.168.2.236:4013')
    expect(env.ACCOUNT_APP_HOST).toBe('http://192.168.2.236:3077')
  })
})

describe('a production build', () => {
  it('reaches the Media Server that serves it', async () => {
    process.env.NODE_ENV = 'production'

    const env = await import('./env')

    expect(env.MEDIA_SERVER_HOST).toBe('http://192.168.2.236:3090')
    expect(env.CLOUD_AUTH_HOST).toBe('https://auth-api.cardinalapps.cloud')
  })
})
