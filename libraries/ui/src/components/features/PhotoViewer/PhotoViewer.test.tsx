import { describe, it, expect, afterEach, vi } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import zoomer from 'vanilla-js-wheel-zoom'

import PhotoViewer from './PhotoViewer'
import type { PhotoViewerProps } from './PhotoViewer'

vi.mock('./PhotoViewerSidebar', () => ({ default: () => null }))
vi.mock('vanilla-js-wheel-zoom', () => ({
  default: { create: vi.fn(() => ({ destroy: vi.fn(), maxZoomDown: vi.fn() })) },
}))

const create = vi.mocked(zoomer.create)

const renderViewer = (props: PhotoViewerProps) => {
  const store = configureStore({ reducer: { settings: () => ({ current: { lang: 'en' } }) } })
  return render(<Provider store={store}><PhotoViewer {...props} /></Provider>)
}

const deferred = () => {
  let resolve: (src: string) => void
  const promise = new Promise<string>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('PhotoViewer', () => {
  it('destroys the wheel zoom of a photo it moves away from, and of the last one on unmount', async () => {
    const viewer = renderViewer({ photos: ['a.jpg', 'b.jpg'] })
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    const first = create.mock.results[0].value

    fireEvent.keyDown(document, { key: 'ArrowRight' })
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2))
    const second = create.mock.results[1].value

    expect(first.destroy).toHaveBeenCalled()
    expect(second.destroy).not.toHaveBeenCalled()

    viewer.unmount()

    expect(second.destroy).toHaveBeenCalled()
  })

  it('shows the photo it moved to when an earlier one finishes loading last', async () => {
    const a = deferred()
    const b = deferred()

    const viewer = renderViewer({ photos: [() => a.promise, () => b.promise] as unknown as PhotoViewerProps['photos'] })
    fireEvent.keyDown(document, { key: 'ArrowRight' })

    await act(async () => b.resolve('b.jpg'))
    await act(async () => a.resolve('a.jpg'))

    expect(viewer.container.querySelector('img')?.getAttribute('src')).toBe('b.jpg')
  })
})
