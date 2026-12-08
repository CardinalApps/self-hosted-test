import { test, expect, describe } from '@jest/globals'

import { DEMO_MEDIA_SERVER, isDemoMediaServer, demoServesApp } from '../src/media-server/demo'

describe('DEMO_MEDIA_SERVER', () => {
  test('is the public demo, with the credentials cardinalapps.io/demo publishes', () => {
    expect(DEMO_MEDIA_SERVER.origin).toBe('https://media-server-demo.cardinalapps.io')
    expect(DEMO_MEDIA_SERVER.credentials).toEqual({ username: 'everyone', password: 'demo' })
  })
})

describe('isDemoMediaServer()', () => {
  test('matches the demo origin and any URL on it', () => {
    expect(isDemoMediaServer(DEMO_MEDIA_SERVER.origin)).toBe(true)
    expect(isDemoMediaServer(`${DEMO_MEDIA_SERVER.origin}/`)).toBe(true)
    expect(isDemoMediaServer(`${DEMO_MEDIA_SERVER.origin}/api/v1/instance?x=1`)).toBe(true)
    expect(isDemoMediaServer(new URL(`${DEMO_MEDIA_SERVER.origin}/api/v1/instance`))).toBe(true)
  })

  test('does not match a lookalike host or another server', () => {
    expect(isDemoMediaServer('https://media-server-demo.cardinalapps.io.evil.test/api')).toBe(false)
    expect(isDemoMediaServer('http://media-server-demo.cardinalapps.io/api')).toBe(false)
    expect(isDemoMediaServer('https://server.test/api/v1/instance')).toBe(false)
  })

  test('reads a relative or malformed URL as not the demo', () => {
    expect(isDemoMediaServer('/api/v1/instance')).toBe(false)
    expect(isDemoMediaServer('')).toBe(false)
    expect(isDemoMediaServer(null)).toBe(false)
  })
})

describe('demoServesApp()', () => {
  test('is Cinema and Photos only', () => {
    expect(demoServesApp('cinema')).toBe(true)
    expect(demoServesApp('photos')).toBe(true)
    expect(demoServesApp('music')).toBe(false)
    expect(demoServesApp('admin')).toBe(false)
  })
})
