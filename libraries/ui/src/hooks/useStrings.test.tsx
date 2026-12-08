import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'

import { store } from '../store'
import { readString, useStrings } from './useStrings'
import type { StringList } from '../types/i18n'

const list = {
  'greeting': { en: 'Hello' },
  'queue.count': { en: '{num} of {total} tracks' },
} satisfies StringList

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <Provider store={store}>{children}</Provider>
)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('readString', () => {
  it('reads the string for the language', () => {
    expect(readString(list, 'greeting', 'en')).toBe('Hello')
  })

  it('falls back to English for a language the list has no translation in', () => {
    expect(readString(list, 'greeting', 'fr')).toBe('Hello')
  })

  it('fills placeholders', () => {
    expect(readString(list, 'queue.count', 'en', undefined, { num: 3, total: 12 })).toBe('3 of 12 tracks')
  })

  /* The regression this whole module exists for: `list[key][lang]` on a missing key throws, and the
     root error boundary turns that into the crash screen for the entire app. */
  it('returns the key instead of throwing when the string is missing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(readString(list, 'nope', 'en')).toBe('nope')
  })

  it('prefers a caller fallback over the key', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(readString(list, 'nope', 'en', 'Unknown')).toBe('Unknown')
  })

  // Each test below uses a key of its own: reporting is deduped per key for the life of the module
  it('reports the missing key so it does not go unnoticed', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    readString(list, 'unreported.key', 'en')

    expect(error).toHaveBeenCalledWith('[i18n] missing string: unreported.key')
  })

  it('reports a given key once, so a re-rendering component cannot flood the console', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    readString(list, 'noisy.key', 'en')
    readString(list, 'noisy.key', 'en')
    readString(list, 'noisy.key', 'en')

    expect(error).toHaveBeenCalledTimes(1)
  })
})

describe('useStrings', () => {
  it('binds the list to the current language', () => {
    const { result } = renderHook(() => useStrings(list), { wrapper })

    expect(result.current('greeting')).toBe('Hello')
    expect(result.current('queue.count', { num: 1, total: 2 })).toBe('1 of 2 tracks')
  })

  it('takes a runtime key through the escape hatch, with the fallback standing in', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const { result } = renderHook(() => useStrings(list), { wrapper })

    expect(result.current.dynamic('greeting', 'Unknown')).toBe('Hello')
    expect(result.current.dynamic('job.unheard-of.name', 'Unknown')).toBe('Unknown')
  })
})
