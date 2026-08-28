import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { startSessionTracker } from './session'
import { SessionDurationBucket } from './duration'

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
}

beforeEach(() => {
  vi.useFakeTimers()
  setVisibility('visible')
})

afterEach(() => {
  vi.useRealTimers()
})

describe('startSessionTracker', () => {
  it('attaches no listeners until it is started', () => {
    const docSpy = vi.spyOn(document, 'addEventListener')
    const winSpy = vi.spyOn(window, 'addEventListener')

    expect(docSpy).not.toHaveBeenCalled()
    expect(winSpy).not.toHaveBeenCalled()

    docSpy.mockRestore()
    winSpy.mockRestore()
  })

  it('removes every listener it attached when stopped', () => {
    const added: string[] = []
    const removed: string[] = []
    const docAdd = vi.spyOn(document, 'addEventListener').mockImplementation((t) => { added.push(String(t)) })
    const winAdd = vi.spyOn(window, 'addEventListener').mockImplementation((t) => { added.push(String(t)) })
    const docRemove = vi.spyOn(document, 'removeEventListener').mockImplementation((t) => { removed.push(String(t)) })
    const winRemove = vi.spyOn(window, 'removeEventListener').mockImplementation((t) => { removed.push(String(t)) })

    const tracker = startSessionTracker(() => {})
    expect(added.sort()).toEqual(['pagehide', 'visibilitychange'])

    tracker.stop()
    expect(removed.sort()).toEqual(['pagehide', 'visibilitychange'])

    docAdd.mockRestore()
    winAdd.mockRestore()
    docRemove.mockRestore()
    winRemove.mockRestore()
  })

  it('reports the bucketed duration when the page is hidden', () => {
    const onEnded = vi.fn()
    const tracker = startSessionTracker(onEnded)

    vi.advanceTimersByTime(7 * 60_000)
    setVisibility('hidden')
    document.dispatchEvent(new Event('visibilitychange'))

    expect(onEnded).toHaveBeenCalledTimes(1)
    expect(onEnded).toHaveBeenCalledWith(SessionDurationBucket.FIVE_TO_15M)

    tracker.stop()
  })

  it('ignores a visibilitychange back to visible', () => {
    const onEnded = vi.fn()
    const tracker = startSessionTracker(onEnded)

    document.dispatchEvent(new Event('visibilitychange'))
    expect(onEnded).not.toHaveBeenCalled()

    tracker.stop()
  })

  it('reports exactly once however many times the page is hidden', () => {
    const onEnded = vi.fn()
    const tracker = startSessionTracker(onEnded)

    vi.advanceTimersByTime(2 * 60_000)
    setVisibility('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    setVisibility('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    setVisibility('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pagehide'))

    expect(onEnded).toHaveBeenCalledTimes(1)

    tracker.stop()
  })

  it('reports on pagehide when visibilitychange never fired', () => {
    const onEnded = vi.fn()
    const tracker = startSessionTracker(onEnded)

    vi.advanceTimersByTime(90 * 60_000)
    window.dispatchEvent(new Event('pagehide'))

    expect(onEnded).toHaveBeenCalledWith(SessionDurationBucket.OVER_60M)

    tracker.stop()
  })

  it('reports nothing after being stopped', () => {
    const onEnded = vi.fn()
    const tracker = startSessionTracker(onEnded)

    tracker.stop()

    setVisibility('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pagehide'))

    expect(onEnded).not.toHaveBeenCalled()
  })
})
