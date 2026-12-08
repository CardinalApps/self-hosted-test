import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

import CrashError from './CrashError'
import i18n from './i18n'
import { ErrorBoundary } from '../../../lib/react-error-boundary'
import { getStorageKey } from '../../../store/utils/getStorageKey'

const Boom = () => {
  throw new Error('rehydration went badly')
}

const realLocation = window.location
const reload = vi.fn()

beforeEach(() => {
  localStorage.clear()
  reload.mockClear()
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...realLocation, reload },
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
  vi.restoreAllMocks()
})

describe('CrashError', () => {
  it('offers the recovery action in place of a subtree that crashed', () => {
    render(
      <ErrorBoundary fallback={<CrashError />}>
        <Boom />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('button', { name: i18n['crash-error.reset']['en'] })).toBeTruthy()
  })

  it('drops the persisted store and reloads when the recovery action is taken', () => {
    localStorage.setItem(getStorageKey(), JSON.stringify({ schemaVersion: 1, state: {} }))
    localStorage.setItem('@cardinal/cloud_user_tolkien', 'cloud-token')

    render(
      <ErrorBoundary fallback={<CrashError />}>
        <Boom />
      </ErrorBoundary>,
    )

    fireEvent.click(screen.getByRole('button', { name: i18n['crash-error.reset']['en'] }))

    expect(localStorage.getItem(getStorageKey())).toBeNull()
    expect(localStorage.getItem('@cardinal/cloud_user_tolkien')).toBe('cloud-token')
    expect(reload).toHaveBeenCalled()
  })
})
