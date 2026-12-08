import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('../mediaServer/mediaServerAPI', () => ({
  default: vi.fn(() => Promise.resolve({})),
}))

import mediaServerAPI from '../mediaServer/mediaServerAPI'
import {
  setTelemetryEnabled,
  isTelemetryEnabled,
  capturePageView,
  captureFeature,
  captureSessionEnded,
  TELEMETRY_ENDPOINT,
} from './capture'
import { TelemetryEventType, TelemetryFeature } from './types'
import { SessionDurationBucket } from './duration'
import { CardinalApp } from '../env/cardinal'

const post = vi.mocked(mediaServerAPI)

const lastBody = () => (post.mock.calls.at(-1)?.[2]?.body) as { events: { type: string, props?: Record<string, unknown> }[] }

beforeEach(() => {
  post.mockClear()
  post.mockImplementation(() => Promise.resolve({}))
  setTelemetryEnabled(false)
})

afterEach(() => {
  setTelemetryEnabled(false)
})

describe('the gate', () => {
  it('starts closed', () => {
    expect(isTelemetryEnabled()).toBe(false)
  })

  it('sends nothing at all while the setting is off', () => {
    capturePageView(CardinalApp.MUSIC, '/artists/1234')
    captureFeature(TelemetryFeature.SEARCH)
    captureSessionEnded(SessionDurationBucket.FIVE_TO_15M)

    expect(post).not.toHaveBeenCalled()
  })

  it('starts and stops capture without a reload', () => {
    setTelemetryEnabled(true)
    capturePageView(CardinalApp.MUSIC, '/tracks')
    expect(post).toHaveBeenCalledTimes(1)

    setTelemetryEnabled(false)
    capturePageView(CardinalApp.MUSIC, '/tracks')
    expect(post).toHaveBeenCalledTimes(1)

    setTelemetryEnabled(true)
    capturePageView(CardinalApp.MUSIC, '/tracks')
    expect(post).toHaveBeenCalledTimes(2)
  })

  it('does not buffer anything captured while off', () => {
    capturePageView(CardinalApp.MUSIC, '/tracks')
    captureFeature(TelemetryFeature.SEARCH)

    setTelemetryEnabled(true)
    expect(post).not.toHaveBeenCalled()
  })
})

describe('page views', () => {
  beforeEach(() => setTelemetryEnabled(true))

  it('posts one event to the media server telemetry endpoint', () => {
    capturePageView(CardinalApp.MUSIC, '/artists/1234')

    expect(post).toHaveBeenCalledTimes(1)
    const [endpoint, method] = post.mock.calls[0]
    expect(endpoint).toBe(TELEMETRY_ENDPOINT)
    expect(method).toBe('POST')
    expect(lastBody().events).toHaveLength(1)
  })

  it('sends the route pattern, never the populated path', () => {
    capturePageView(CardinalApp.MUSIC, '/artists/1234')

    const [event] = lastBody().events
    expect(event.type).toBe(TelemetryEventType.PAGE_VIEW)
    expect(event.props).toEqual({ route: '/artists/:id' })
    expect(JSON.stringify(event)).not.toContain('1234')
  })

  it('drops a route that is not on the allowlist', () => {
    capturePageView(CardinalApp.MUSIC, '/artists/1234/edit')
    capturePageView(CardinalApp.ADMIN, '/users/42')

    expect(post).not.toHaveBeenCalled()
  })

  it('counts every navigation, including consecutive views of one pattern', () => {
    capturePageView(CardinalApp.MUSIC, '/artists/1')
    capturePageView(CardinalApp.MUSIC, '/artists/2')
    capturePageView(CardinalApp.MUSIC, '/artists/2')

    expect(post).toHaveBeenCalledTimes(3)

    for (const call of post.mock.calls) {
      const body = call[2]?.body as { events: { props?: Record<string, unknown> }[] }
      expect(body.events[0].props).toEqual({ route: '/artists/:id' })
    }
  })

  it('still counts every navigation after the gate is toggled', () => {
    capturePageView(CardinalApp.MUSIC, '/tracks')
    setTelemetryEnabled(false)
    setTelemetryEnabled(true)
    capturePageView(CardinalApp.MUSIC, '/tracks')

    expect(post).toHaveBeenCalledTimes(2)
  })
})

describe('feature usage', () => {
  beforeEach(() => setTelemetryEnabled(true))

  it('sends the enum member', () => {
    captureFeature(TelemetryFeature.SEARCH)

    const [event] = lastBody().events
    expect(event.type).toBe(TelemetryEventType.FEATURE_USED)
    expect(event.props).toEqual({ feature: TelemetryFeature.SEARCH })
  })

  it('counts every use rather than deduplicating', () => {
    captureFeature(TelemetryFeature.SEARCH)
    captureFeature(TelemetryFeature.SEARCH)

    expect(post).toHaveBeenCalledTimes(2)
  })

  it('drops a value that is not in the enum', () => {
    captureFeature('user typed this' as TelemetryFeature)

    expect(post).not.toHaveBeenCalled()
  })
})

describe('session end', () => {
  beforeEach(() => setTelemetryEnabled(true))

  it('sends the bucket and nothing to join on', () => {
    captureSessionEnded(SessionDurationBucket.FIVE_TO_15M)

    const [event] = lastBody().events
    expect(event.type).toBe(TelemetryEventType.SESSION_ENDED)
    expect(event.props).toEqual({ duration: '5-15m' })
  })

  it('drops a bucket that is not in the enum', () => {
    captureSessionEnded('27 minutes' as SessionDurationBucket)

    expect(post).not.toHaveBeenCalled()
  })
})

describe('failure handling', () => {
  beforeEach(() => setTelemetryEnabled(true))

  it('swallows a rejected post without throwing or retrying', async () => {
    post.mockImplementation(() => Promise.reject(new Error('503')))

    expect(() => captureFeature(TelemetryFeature.SEARCH)).not.toThrow()
    await Promise.resolve()
    await Promise.resolve()

    expect(post).toHaveBeenCalledTimes(1)
  })

  it('swallows a synchronous throw from the transport', () => {
    post.mockImplementation(() => { throw new Error('offline') })

    expect(() => captureFeature(TelemetryFeature.SEARCH)).not.toThrow()
  })
})
