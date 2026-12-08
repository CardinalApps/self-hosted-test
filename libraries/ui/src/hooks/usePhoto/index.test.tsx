import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as React from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { act, cleanup, renderHook } from '@testing-library/react'

import mediaServerAPI from '../../lib/mediaServer/mediaServerAPI'
import usePhoto from '.'

vi.mock('../../lib/mediaServer/mediaServerAPI', () => ({ default: vi.fn() }))

const api = vi.mocked(mediaServerAPI)
const revoke = vi.fn()
const originalRevoke = URL.revokeObjectURL

let pendingBlobs: Array<{ photoId: string, resolve: () => void }>
let created: string[]

const store = configureStore({ reducer: { settings: () => ({ current: { lang: 'en' } }) } })

const render = (photoId: number, strict = false) => renderHook(({ id }) => usePhoto(id), {
  initialProps: { id: photoId },
  wrapper: ({ children }: { children: React.ReactNode }) => {
    const tree = <Provider store={store}>{children}</Provider>
    return strict ? <React.StrictMode>{tree}</React.StrictMode> : tree
  },
})

beforeEach(() => {
  pendingBlobs = []
  created = []
  URL.revokeObjectURL = revoke
  api.mockImplementation((endpoint: string) => {
    const [, photoId, kind] = endpoint.match(/^\/photo\/(\d+)(\/blob)?/)

    if (!kind) {
      return Promise.resolve({ id: Number(photoId) })
    }

    return new Promise((resolve) => {
      pendingBlobs.push({
        photoId,
        resolve: () => {
          const blobUrl = `blob:${photoId}:${created.length}`
          created.push(blobUrl)
          resolve({ blobUrl, response: { headers: new Headers() } })
        },
      })
    })
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  URL.revokeObjectURL = originalRevoke
})

describe('usePhoto', () => {
  it('stops loading when the metadata request fails', async () => {
    const respond = api.getMockImplementation()
    api.mockImplementation((endpoint: string) => endpoint.endsWith('/blob') ? respond(endpoint) : Promise.reject(new Error('offline')))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const hook = render(1)
    await act(async () => pendingBlobs.forEach(({ resolve }) => resolve()))

    expect(hook.result.current.photoLoading).toBe(false)
    expect(hook.result.current.photoObj?.src).toMatch(/^blob:1:/)
  })

  it('keeps the newest photo when an older one answers last', async () => {
    const hook = render(1)
    hook.rerender({ id: 2 })

    await act(async () => pendingBlobs.find(({ photoId }) => photoId === '2').resolve())
    expect(hook.result.current.photoLoading).toBe(false)

    await act(async () => pendingBlobs.find(({ photoId }) => photoId === '1').resolve())

    const shown = hook.result.current.photoObj?.src as string
    expect(shown).toMatch(/^blob:2:/)
    expect(hook.result.current.photoLoading).toBe(false)
    expect(revoke.mock.calls).toEqual(created.filter((url) => url !== shown).map((url) => [url]))
  })

  it('revokes every photo it fetched once it unmounts in StrictMode', async () => {
    const hook = render(1, true)
    await act(async () => pendingBlobs.forEach(({ resolve }) => resolve()))

    const shown = hook.result.current.photoObj?.src
    expect(shown).toBeTruthy()
    expect(revoke).not.toHaveBeenCalledWith(shown)

    hook.unmount()

    expect(revoke.mock.calls.map(([url]) => url).sort()).toEqual([...created].sort())
  })
})
