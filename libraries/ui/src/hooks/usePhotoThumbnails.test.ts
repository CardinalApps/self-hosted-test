import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { StrictMode } from 'react'
import { act, cleanup, renderHook } from '@testing-library/react'

import mediaServerAPI from '../lib/mediaServer/mediaServerAPI'
import { usePhotoThumbnails } from './usePhotoThumbnails'

vi.mock('../lib/mediaServer/mediaServerAPI', () => ({ default: vi.fn() }))

const api = vi.mocked(mediaServerAPI)
const revoke = vi.fn()
const originalRevoke = URL.revokeObjectURL

let pending: Array<() => void>
let created: string[]

beforeEach(() => {
  pending = []
  created = []
  URL.revokeObjectURL = revoke
  api.mockImplementation(() => new Promise((resolve) => {
    pending.push(() => {
      const blobUrl = `blob:${created.length}`
      created.push(blobUrl)
      resolve({ blobUrl })
    })
  }))
})

const answerAll = () => act(async () => pending.splice(0).forEach((resolve) => resolve()))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  URL.revokeObjectURL = originalRevoke
})

describe('usePhotoThumbnails object URLs', () => {
  it('revokes thumbnails that arrive after StrictMode unmounted the first effect', async () => {
    const hook = renderHook(() => usePhotoThumbnails([{ photoId: 1 }]), { wrapper: StrictMode })
    await act(async () => pending.forEach((resolve) => resolve()))

    const shown = hook.result.current['1']
    expect(shown).toBeTruthy()
    expect(revoke).not.toHaveBeenCalledWith(shown)

    hook.unmount()

    expect(revoke.mock.calls.map(([url]) => url).sort()).toEqual([...created].sort())
  })

  it('keeps the shown thumbnails until the next set replaces them', async () => {
    const hook = renderHook(({ photoId }) => usePhotoThumbnails([{ photoId }]), { initialProps: { photoId: 1 } })
    await answerAll()
    const first = hook.result.current['1']
    expect(first).toBeTruthy()

    hook.rerender({ photoId: 2 })
    expect(revoke).not.toHaveBeenCalledWith(first)

    await answerAll()

    const shown = hook.result.current['2']
    expect(shown).toBeTruthy()
    expect(revoke.mock.calls.map(([url]) => url).sort()).toEqual(created.filter((url) => url !== shown).sort())
  })
})
