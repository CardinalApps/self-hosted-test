import { describe, test, expect, jest, beforeEach, afterEach } from '@jest/globals'

import { HlsSession } from './hls-session'
import { HlsSessionService, IDLE_TIMEOUT_MS, readSessionLimits } from './hls-session.service'

// Just what the service reads of a session; a real one would spawn FFmpeg
function fakeSession(id: string, options: { full?: boolean, userId?: string, playerId?: string, diskBytes?: number, idleMs?: number } = {}) {
  return {
    sessionId: id,
    state: 'running',
    isFullTranscode: !!options.full,
    init: { userId: options.userId ?? 'user', playerId: options.playerId ?? id },
    lastRequestAt: Date.now() - (options.idleMs ?? 0),
    diskBytes: () => options.diskBytes ?? 0,
    destroy: jest.fn(function (this: { state: string }) { this.state = 'stopped' }),
  } as unknown as HlsSession
}

// The variables are read by name, as the server reads them
const setEnv = (name: string, value: string) => { process.env[name] = value }

function serviceWith(...sessions: HlsSession[]): HlsSessionService {
  const service = new HlsSessionService()
  const map = (service as unknown as { sessions: Map<string, HlsSession> }).sessions
  sessions.forEach((session) => map.set(session.sessionId, session))
  return service
}

describe('HlsSessionService', () => {
  const saved = { ...process.env }

  afterEach(() => {
    process.env = { ...saved }
  })

  describe('limits', () => {
    test('default to two full transcodes, six light sessions and 20 GB, and read the environment', () => {
      expect(readSessionLimits()).toEqual({ maxFull: 2, maxLight: 6, diskBudgetBytes: 20 * 1024 ** 3 })

      setEnv('TRANSCODE_MAX_FULL_SESSIONS', '1')
      setEnv('TRANSCODE_MAX_LIGHT_SESSIONS', '0')
      setEnv('TRANSCODE_DISK_BUDGET_GB', '5')

      expect(readSessionLimits()).toEqual({ maxFull: 1, maxLight: 0, diskBudgetBytes: 5 * 1024 ** 3 })
    })

    test('ignore a value that is not a count', () => {
      setEnv('TRANSCODE_MAX_FULL_SESSIONS', 'many')
      expect(readSessionLimits().maxFull).toBe(2)
    })
  })

  describe('admission', () => {
    test('refuses a third full transcode, and still takes a light session', () => {
      const service = serviceWith(fakeSession('a', { full: true }), fakeSession('b', { full: true }))

      expect(service.admission(true, 8_000_000)).toMatch(/already converting 2 videos/)
      expect(service.admission(false, 10_000_000)).toBeNull()
    })

    test('counts light sessions on their own', () => {
      const service = serviceWith(...Array.from({ length: 6 }, (_, index) => fakeSession(`l${index}`)))

      expect(service.admission(false, 10_000_000)).toMatch(/already preparing 6 videos/)
      expect(service.admission(true, 8_000_000)).toBeNull()
    })

    test('refuses a session whose segments would take the disk over its budget', () => {
      setEnv('TRANSCODE_DISK_BUDGET_GB', '1')
      const service = serviceWith(fakeSession('a', { diskBytes: 0.9 * 1024 ** 3 }))

      // About 24 segments of 6 s at 40 Mb/s is 720 MB
      expect(service.admission(false, 40_000_000)).toMatch(/no disk space left/)
      expect(service.admission(false, 2_000_000)).toBeNull()
    })

    test('says so when a kind of session is turned off', () => {
      setEnv('TRANSCODE_MAX_FULL_SESSIONS', '0')
      expect(serviceWith().admission(true, 8_000_000)).toBe('This server is set not to convert video')
    })
  })

  test('ends a player\'s session when it starts something else, and nobody else\'s', () => {
    const mine = fakeSession('a', { userId: 'u1', playerId: 'roku-1' })
    const otherUser = fakeSession('b', { userId: 'u2', playerId: 'roku-1' })
    const otherPlayer = fakeSession('c', { userId: 'u1', playerId: 'web-1' })
    const service = serviceWith(mine, otherUser, otherPlayer)

    service.endPlayerSession('u1', 'roku-1')

    expect(mine.destroy).toHaveBeenCalled()
    expect(service.list().map((session) => session.sessionId)).toEqual(['b', 'c'])
    expect(() => service.get('a')).toThrow('No such transcode session')
  })

  describe('idle sessions', () => {
    beforeEach(() => {
      jest.useFakeTimers()
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    test('are stopped and forgotten after two minutes without a request', () => {
      const idle = fakeSession('idle', { idleMs: IDLE_TIMEOUT_MS + 1000 })
      const busy = fakeSession('busy', { idleMs: 5000 })
      const service = serviceWith(idle, busy)

      ;(service as unknown as { reap: () => void }).reap()

      expect(idle.destroy).toHaveBeenCalled()
      expect(busy.destroy).not.toHaveBeenCalled()
      expect(service.list().map((session) => session.sessionId)).toEqual(['busy'])
    })
  })
})
