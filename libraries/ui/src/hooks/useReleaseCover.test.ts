import { describe, it, expect, beforeEach, vi } from 'vitest'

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
    expect(mediaServerAPI).toHaveBeenCalledTimes(1)

    const second = renderHook(() => useReleaseCover('501', 'small_nocrop'))
    await waitFor(() => expect(second.result.current[1].coverIsLoading).toBe(false))

    expect(mediaServerAPI).toHaveBeenCalledTimes(1)
    expect(second.result.current[0]).toBeFalsy()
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

    expect(mediaServerAPI).toHaveBeenCalledTimes(2)
  })
})
