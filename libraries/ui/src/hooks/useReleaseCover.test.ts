import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { StrictMode } from 'react'

import { forgetMissingCovers, isCoverKnownMissing, rememberMissingCover } from './useReleaseCover'

beforeEach(() => {
  forgetMissingCovers()
})

describe('the missing cover memo', () => {
  it('does not claim a cover is missing before anything asked for it', () => {
    expect(isCoverKnownMissing('12', 'small_nocrop')).toBe(false)
  })

  /*
   * The regression this exists for: the server answers these with no-cache, so nothing but
   * this memo stops a page re-requesting the same 404 for every release it draws, once per
   * render, and each one is a relay round trip.
   */
  it('remembers a cover the server said it does not have', () => {
    rememberMissingCover('12', 'small_nocrop')

    expect(isCoverKnownMissing('12', 'small_nocrop')).toBe(true)
  })

  it('remembers per size, so a release missing one size can still load the other', () => {
    rememberMissingCover('12', 'medium_nocrop')

    expect(isCoverKnownMissing('12', 'medium_nocrop')).toBe(true)
    expect(isCoverKnownMissing('12', 'small_nocrop')).toBe(false)
  })

  it('keeps releases apart', () => {
    rememberMissingCover('12', 'small_nocrop')

    expect(isCoverKnownMissing('13', 'small_nocrop')).toBe(false)
  })

  it('treats a numeric and a string release id as the same release', () => {
    rememberMissingCover(12, 'small_nocrop')

    expect(isCoverKnownMissing('12', 'small_nocrop')).toBe(true)
  })

  /* Only a 404 means the cover is not there; a timeout or a 401 is about the request. */
  it('only remembers a 404', () => {
    rememberMissingCover('12', 'small_nocrop', { status: 500 })
    rememberMissingCover('13', 'small_nocrop', { status: 401 })
    rememberMissingCover('14', 'small_nocrop', new Error('Failed to fetch'))
    rememberMissingCover('15', 'small_nocrop', { status: 404 })

    expect(isCoverKnownMissing('12', 'small_nocrop')).toBe(false)
    expect(isCoverKnownMissing('13', 'small_nocrop')).toBe(false)
    expect(isCoverKnownMissing('14', 'small_nocrop')).toBe(false)
    expect(isCoverKnownMissing('15', 'small_nocrop')).toBe(true)
  })

  it('remembers a 404 when no error is given, for callers that already know it was one', () => {
    rememberMissingCover('12', 'small_nocrop')

    expect(isCoverKnownMissing('12', 'small_nocrop')).toBe(true)
  })
})

describe('useReleaseCover', () => {
  beforeEach(() => {
    vi.resetModules()
    forgetMissingCovers()
  })

  it('does not request a cover the server has already 404ed', async () => {
    const mediaServerAPI = vi.fn().mockRejectedValue({ status: 404 })

    vi.doMock('../lib/mediaServer/mediaServerAPI', () => ({ default: mediaServerAPI }))

    const { renderHook, waitFor } = await import('@testing-library/react')
    const { useReleaseCover, forgetMissingCovers: forget } = await import('./useReleaseCover')

    forget()

    const first = renderHook(() => useReleaseCover('501', 'small_nocrop'))
    await waitFor(() => expect(first.result.current[1].coverIsLoading).toBe(false))
    const requests = mediaServerAPI.mock.calls.length
    expect(requests).toBeGreaterThan(0)

    const second = renderHook(() => useReleaseCover('501', 'small_nocrop'))
    await waitFor(() => expect(second.result.current[1].coverIsLoading).toBe(false))

    expect(mediaServerAPI).toHaveBeenCalledTimes(requests)
    expect(second.result.current[0]).toBeFalsy()
  })

  it('falls back to no artwork when the request answers with nothing', async () => {
    const mediaServerAPI = vi.fn().mockResolvedValue(null)
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    vi.doMock('../lib/mediaServer/mediaServerAPI', () => ({ default: mediaServerAPI }))

    const { renderHook, waitFor } = await import('@testing-library/react')
    const { useReleaseCover, isCoverKnownMissing: known } = await import('./useReleaseCover')

    const hook = renderHook(() => useReleaseCover('503', 'small_nocrop'))
    await waitFor(() => expect(hook.result.current[1].coverIsLoading).toBe(false))

    expect(hook.result.current[0]).toBeFalsy()
    expect(known('503', 'small_nocrop')).toBe(false)
    expect(logged).not.toHaveBeenCalled()
    logged.mockRestore()
  })

  it('still requests a size that has not 404ed for that release', async () => {
    const mediaServerAPI = vi.fn().mockRejectedValue({ status: 404 })

    vi.doMock('../lib/mediaServer/mediaServerAPI', () => ({ default: mediaServerAPI }))

    const { renderHook, waitFor } = await import('@testing-library/react')
    const { useReleaseCover, forgetMissingCovers: forget } = await import('./useReleaseCover')

    forget()

    const small = renderHook(() => useReleaseCover('502', 'small_nocrop'))
    await waitFor(() => expect(small.result.current[1].coverIsLoading).toBe(false))

    const medium = renderHook(() => useReleaseCover('502', 'medium_nocrop'))
    await waitFor(() => expect(medium.result.current[1].coverIsLoading).toBe(false))

    const requestedSizes = mediaServerAPI.mock.calls.map(([endpoint]) => new URL(endpoint, 'http://x').searchParams.get('size'))
    expect(new Set(requestedSizes)).toEqual(new Set(['small_nocrop', 'medium_nocrop']))
  })
})

describe('useReleaseCover object URLs', () => {
  const revoke = vi.fn()
  const originalRevoke = URL.revokeObjectURL

  beforeEach(() => {
    vi.resetModules()
    revoke.mockClear()
    URL.revokeObjectURL = revoke
  })

  afterEach(() => {
    URL.revokeObjectURL = originalRevoke
  })

  const setup = async () => {
    const pending: Array<{ releaseId: string, blobUrl: string, resolve: () => void }> = []
    const mediaServerAPI = vi.fn((endpoint: string) => new Promise((resolve) => {
      const releaseId = endpoint.match(/releases\/(\w+)\//)[1]
      const blobUrl = `blob:${releaseId}:${pending.length}`
      pending.push({ releaseId, blobUrl, resolve: () => resolve({ blobUrl }) })
    }))

    vi.doMock('../lib/mediaServer/mediaServerAPI', () => ({ default: mediaServerAPI }))

    const { act, renderHook } = await import('@testing-library/react')
    const { useReleaseCover } = await import('./useReleaseCover')

    const answer = (releaseId: string) => act(async () => {
      pending.filter((request) => request.releaseId === releaseId).forEach(({ resolve }) => resolve())
    })
    const revokedExcept = (shown: string) => expect(revoke.mock.calls.map(([url]) => url).sort())
      .toEqual(pending.map(({ blobUrl }) => blobUrl).filter((url) => url !== shown).sort())

    return { act, renderHook, useReleaseCover, pending, answer, revokedExcept }
  }

  it('revokes every cover it fetched once it unmounts in StrictMode', async () => {
    const { act, renderHook, useReleaseCover, pending } = await setup()

    const hook = renderHook(() => useReleaseCover('601'), { wrapper: StrictMode })
    await act(async () => pending.forEach(({ resolve }) => resolve()))

    const shown = hook.result.current[0]
    expect(shown).toBeTruthy()
    expect(revoke).not.toHaveBeenCalledWith(shown)

    hook.unmount()

    expect(revoke.mock.calls.map(([url]) => url).sort()).toEqual(pending.map(({ blobUrl }) => blobUrl).sort())
  })

  it('keeps the newest release when an older request answers last', async () => {
    const { renderHook, useReleaseCover, answer, revokedExcept } = await setup()

    const hook = renderHook(({ id }) => useReleaseCover(id), { initialProps: { id: '601' } })
    hook.rerender({ id: '602' })

    await answer('602')
    await answer('601')

    const shown = hook.result.current[0]
    expect(shown).toMatch(/^blob:602:/)
    revokedExcept(shown)
  })

  it('revokes a cover only once the next one replaces it', async () => {
    const { renderHook, useReleaseCover, answer, revokedExcept } = await setup()

    const hook = renderHook(({ id }) => useReleaseCover(id), { initialProps: { id: '601' } })
    await answer('601')
    const first = hook.result.current[0]
    expect(first).toMatch(/^blob:601:/)

    hook.rerender({ id: '602' })
    expect(revoke).not.toHaveBeenCalledWith(first)

    await answer('602')

    const shown = hook.result.current[0]
    expect(shown).toMatch(/^blob:602:/)
    revokedExcept(shown)
  })
})
