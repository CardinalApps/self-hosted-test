import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { act, render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

import DirectoryTree, { TreeNode } from './DirectoryTree'
import i18n from './i18n'
import mediaServerAPI from '../../../lib/mediaServer/mediaServerAPI'

vi.mock('../../../lib/mediaServer/mediaServerAPI', () => ({ default: vi.fn() }))

const api = vi.mocked(mediaServerAPI)

const ROOTS = [
  { rootDir: 'movies', name: 'movies', path: '/movies' },
  { rootDir: 'tv', name: 'tv', path: '/tv' },
]

const LISTINGS: Record<string, TreeNode> = {
  '/movies': { name: 'movies', path: '/movies', type: 'directory', children: [{ name: 'open', path: '/movies/open', type: 'directory' }] },
  '/tv': { name: 'tv', path: '/tv', type: 'directory', children: [{ name: 'open', path: '/tv/open', type: 'directory' }] },
}

const renderTree = (props: Parameters<typeof DirectoryTree>[0]) => {
  const store = configureStore({ reducer: { settings: () => ({ current: { lang: 'en' } }) } })
  return render(<Provider store={store}><DirectoryTree {...props} /></Provider>)
}

const requestedQuery = (call: unknown[]) => new URL(call[0] as string, 'http://x').searchParams

beforeEach(() => {
  api.mockImplementation(async (endpoint: string) => {
    if (endpoint === '/ls/roots') return ROOTS
    const path = new URL(endpoint, 'http://x').searchParams.get('path')
    return LISTINGS[path]
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('DirectoryTree error state', () => {
  it('shows a message instead of spinning when the root cannot be listed', async () => {
    api.mockRejectedValue({ status: 404, statusCode: 404, message: 'The music folder is not mounted on this Media Server.' })

    renderTree({ rootDir: 'music' })

    expect(await screen.findByText(i18n['error.not-found']['en'])).toBeTruthy()
    expect(document.querySelector('.loading-dirs')).toBeNull()
  })

  it('tells the user when they may not browse folders', async () => {
    api.mockRejectedValue({ status: 403, statusCode: 403 })

    renderTree({ rootDir: 'music' })

    expect(await screen.findByText(i18n['error.forbidden']['en'])).toBeTruthy()
  })

  it('shows a given error without asking the server', async () => {
    renderTree({ mountedRoots: true, error: 'Not allowed here' })

    expect(screen.getByText('Not allowed here')).toBeTruthy()
    expect(api).not.toHaveBeenCalled()
  })

  it('shows an inline error when a folder fails to expand', async () => {
    renderTree({ mountedRoots: true })
    fireEvent.click(await screen.findByText(i18n['root.movies']['en']))
    await screen.findByText('open')

    api.mockRejectedValueOnce({ status: 504, statusCode: 504 })
    fireEvent.click(screen.getByText('open'))

    expect(await screen.findByText(i18n['error.timeout']['en'])).toBeTruthy()
  })
})

describe('DirectoryTree when the rootDir changes mid-request', () => {
  const pendingListings = () => {
    const pending: Record<string, { resolve: (tree: TreeNode) => void, reject: (error: unknown) => void }> = {}
    api.mockImplementation((endpoint: string) => new Promise((resolve, reject) => {
      pending[new URL(endpoint, 'http://x').searchParams.get('rootDir')] = { resolve, reject }
    }))
    return pending
  }

  const renderSwitchingRoots = () => {
    const store = configureStore({ reducer: { settings: () => ({ current: { lang: 'en' } }) } })
    const view = render(<Provider store={store}><DirectoryTree rootDir="music" /></Provider>)
    view.rerender(<Provider store={store}><DirectoryTree rootDir="photos" /></Provider>)
  }

  it('keeps the newer tree when the older listing answers last', async () => {
    const pending = pendingListings()
    renderSwitchingRoots()

    await act(async () => pending.photos.resolve({ name: 'photos', path: '/photos', type: 'directory', children: [] }))
    await act(async () => pending.music.resolve({ name: 'music', path: '/music', type: 'directory', children: [] }))

    expect(screen.getByText('/photos')).toBeTruthy()
    expect(screen.queryByText('/music')).toBeNull()
  })

  it('ignores an error from the older listing', async () => {
    const pending = pendingListings()
    renderSwitchingRoots()

    await act(async () => pending.photos.resolve({ name: 'photos', path: '/photos', type: 'directory', children: [] }))
    await act(async () => pending.music.reject({ status: 404 }))

    expect(screen.getByText('/photos')).toBeTruthy()
    expect(screen.queryByText(i18n['error.not-found']['en'])).toBeNull()
  })
})

describe('DirectoryTree with every mounted root', () => {
  it('shows one top-level folder per mounted root', async () => {
    renderTree({ mountedRoots: true })

    expect(await screen.findByText(i18n['root.movies']['en'])).toBeTruthy()
    expect(screen.getByText(i18n['root.tv']['en'])).toBeTruthy()
    expect(screen.queryByText(i18n['root.music']['en'])).toBeNull()
  })

  it('says so when the server has no media folders mounted', async () => {
    api.mockResolvedValueOnce([])

    renderTree({ mountedRoots: true })

    expect(await screen.findByText(i18n['error.no-roots']['en'])).toBeTruthy()
  })

  it('lists each root inside its own rootDir, folders only', async () => {
    renderTree({ mountedRoots: true })

    fireEvent.click(await screen.findByText(i18n['root.tv']['en']))
    await screen.findByText('open')

    const query = requestedQuery(api.mock.calls.at(-1))
    expect(query.get('rootDir')).toBe('tv')
    expect(query.get('path')).toBe('/tv')
    expect(query.get('removeFileNodes')).toBe('true')
  })

  it('keeps the rootDir of a nested folder', async () => {
    renderTree({ mountedRoots: true })

    fireEvent.click(await screen.findByText(i18n['root.tv']['en']))
    fireEvent.click(await screen.findByText('open'))

    await waitFor(() => expect(requestedQuery(api.mock.calls.at(-1)).get('path')).toBe('/tv/open'))
    expect(requestedQuery(api.mock.calls.at(-1)).get('rootDir')).toBe('tv')
  })

  it('selects folders across roots', async () => {
    const onSelect = vi.fn()
    renderTree({ mountedRoots: true, multi: true, selectDirectory: true, onSelect })

    fireEvent.click(await screen.findByText(i18n['root.movies']['en']))
    fireEvent.click(await screen.findByText(i18n['root.tv']['en']))
    await waitFor(() => expect(screen.getAllByText('open')).toHaveLength(2))

    const checkboxes = Array.from(document.querySelectorAll<HTMLInputElement>('li[title="open"] input[type="checkbox"]'))
    checkboxes.forEach((checkbox) => fireEvent.click(checkbox))

    await waitFor(() => {
      const selected = onSelect.mock.calls.at(-1)[0] as TreeNode[]
      expect(selected.map((node) => node.path)).toEqual(['/movies/open', '/tv/open'])
    })
  })
})
