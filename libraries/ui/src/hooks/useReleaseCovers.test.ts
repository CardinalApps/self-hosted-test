import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { StrictMode } from 'react'
import { act, cleanup, renderHook } from '@testing-library/react'

import mediaServerAPI from '../lib/mediaServer/mediaServerAPI'
import { sampleImageColors } from '../lib/color/sampleImageColors'
import { forgetMissingCovers } from './useReleaseCover'
import { useReleaseCovers } from './useReleaseCovers'

vi.mock('../lib/mediaServer/mediaServerAPI', () => ({ default: vi.fn() }))
vi.mock('../lib/color/sampleImageColors', () => ({ sampleImageColors: vi.fn() }))

const api = vi.mocked(mediaServerAPI)
const sample = vi.mocked(sampleImageColors)
const revoke = vi.fn()
const originalRevoke = URL.revokeObjectURL

let created: string[]

beforeEach(() => {
  forgetMissingCovers()
  created = []
  URL.revokeObjectURL = revoke
  api.mockImplementation(async () => {
    const blobUrl = `blob:${created.length}`
    created.push(blobUrl)
    return { blobUrl }
  })
  sample.mockResolvedValue(['#ff0000'])
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  URL.revokeObjectURL = originalRevoke
})

const shownSrcs = (covers: Record<string, { src: string }>) => Object.values(covers).map(({ src }) => src)

describe('useReleaseCovers object URLs', () => {
  it('revokes every cover it fetched once it unmounts in StrictMode', async () => {
    const hook = renderHook(() => useReleaseCovers(['1', '2']), { wrapper: StrictMode })
    await act(async () => {})

    expect(Object.keys(hook.result.current)).toEqual(['1', '2'])
    shownSrcs(hook.result.current).forEach((src) => expect(revoke).not.toHaveBeenCalledWith(src))

    hook.unmount()

    expect(revoke.mock.calls.map(([url]) => url).sort()).toEqual([...created].sort())
  })

  it('revokes the previous covers only once the next set replaces them', async () => {
    const hook = renderHook(({ ids }) => useReleaseCovers(ids), { initialProps: { ids: ['1'] } })
    await act(async () => {})
    const first = shownSrcs(hook.result.current)

    hook.rerender({ ids: ['2'] })
    expect(revoke).not.toHaveBeenCalled()
    await act(async () => {})

    expect(Object.keys(hook.result.current)).toEqual(['2'])
    expect(revoke.mock.calls).toEqual([first])
  })

  it('revokes a cover whose colors could not be sampled', async () => {
    sample.mockRejectedValueOnce(new Error('tainted canvas'))

    const hook = renderHook(() => useReleaseCovers(['1']))
    await act(async () => {})

    expect(hook.result.current).toEqual({})
    expect(revoke.mock.calls).toEqual([created])
  })
})
