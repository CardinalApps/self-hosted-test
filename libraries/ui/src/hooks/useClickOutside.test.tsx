import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { act, cleanup, renderHook } from '@testing-library/react'

import useClickOutside from './useClickOutside'

const attached = new Map<string, Set<EventListenerOrEventListenerObject>>()

beforeEach(() => {
  vi.useFakeTimers()
  attached.clear()
  const add = document.addEventListener.bind(document)
  const remove = document.removeEventListener.bind(document)
  vi.spyOn(document, 'addEventListener').mockImplementation((type, listener, options) => {
    if (!attached.has(type)) attached.set(type, new Set())
    attached.get(type)!.add(listener)
    add(type, listener, options)
  })
  vi.spyOn(document, 'removeEventListener').mockImplementation((type, listener, options) => {
    attached.get(type)?.delete(listener)
    remove(type, listener, options)
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const listening = () => (attached.get('click')?.size ?? 0) + (attached.get('keydown')?.size ?? 0)

const wrapper = ({ children }: { children: React.ReactNode }) => <React.StrictMode>{children}</React.StrictMode>

describe('useClickOutside', () => {
  it('listens once per mount', () => {
    renderHook(() => useClickOutside('.inside'), { wrapper })

    act(() => {
      vi.runAllTimers()
    })

    expect(attached.get('click')?.size).toBe(1)
    expect(attached.get('keydown')?.size).toBe(1)
  })

  it('leaves no listeners behind when it unmounts before listening', () => {
    const { unmount } = renderHook(() => useClickOutside('.inside'), { wrapper })

    unmount()
    vi.runAllTimers()

    expect(listening()).toBe(0)
  })

  it('leaves no listeners behind when it unmounts after listening', () => {
    const { unmount } = renderHook(() => useClickOutside('.inside'), { wrapper })

    act(() => {
      vi.runAllTimers()
    })
    unmount()

    expect(listening()).toBe(0)
  })

  it('reports a click outside', () => {
    const { result } = renderHook(() => useClickOutside('.inside'), { wrapper })

    act(() => {
      vi.runAllTimers()
    })
    act(() => {
      document.body.click()
    })

    expect(result.current.clickedOutside).toBe(true)
  })
})
