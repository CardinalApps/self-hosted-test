import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useHasIndexedMusic } from './useHasIndexedMusic'

const query = vi.hoisted(() => vi.fn())

vi.mock('../store/apis/musicTracks', () => ({ useGetMusicTracksQuery: query }))

describe('useHasIndexedMusic', () => {
  beforeEach(() => {
    query.mockReset()
  })

  it('probes for one track across every library', () => {
    query.mockReturnValue({ data: undefined, isSuccess: false })

    renderHook(() => useHasIndexedMusic())

    expect(query).toHaveBeenCalledWith({ take: 1 })
  })

  it('knows nothing until the server answers', () => {
    query.mockReturnValue({ data: undefined, isSuccess: false })

    expect(renderHook(() => useHasIndexedMusic()).result.current).toEqual({ hasIndexedMusic: false, known: false })
  })

  it('reports music once the server returns a track', () => {
    query.mockReturnValue({ data: [[{ id: 1 }], 24166], isSuccess: true })

    expect(renderHook(() => useHasIndexedMusic()).result.current).toEqual({ hasIndexedMusic: true, known: true })
  })

  it('reports none once the server returns no tracks', () => {
    query.mockReturnValue({ data: [[], 0], isSuccess: true })

    expect(renderHook(() => useHasIndexedMusic()).result.current).toEqual({ hasIndexedMusic: false, known: true })
  })
})
