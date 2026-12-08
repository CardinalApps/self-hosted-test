import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

import Toast from './Toast'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Toast', () => {
  /* Toast bodies carry copied links, server messages and other text that did not come from this
     app, and the Admin app that shows them holds the owner's tokens. */
  it('renders a body as text, never as markup', () => {
    const { container } = render(
      <Toast title="Copied" body={'<img src="x" onerror="alert(1)"><b>bold</b>'} />,
    )

    const body = container.querySelector('.toast-body')

    expect(body?.textContent).toBe('<img src="x" onerror="alert(1)"><b>bold</b>')
    expect(body?.querySelector('img')).toBeNull()
    expect(body?.querySelector('b')).toBeNull()
  })

  it('renders markup only when it is handed over as trusted', () => {
    const { container } = render(
      <Toast title="Update" trustedHtmlBody="<p><a href='https://cardinalapps.io'>Release notes</a></p>" />,
    )

    expect(container.querySelector('.toast-body a')?.getAttribute('href')).toBe('https://cardinalapps.io')
    expect(container.querySelector('.toast')?.classList.contains('has-body')).toBe(true)
  })

  it('has no body element without either', () => {
    const { container } = render(<Toast title="Saved" />)

    expect(container.querySelector('.toast-body')).toBeNull()
    expect(container.querySelector('.toast')?.classList.contains('has-body')).toBe(false)
  })

  describe('ttl', () => {
    it('closes once after its ttl and fade-out', () => {
      vi.useFakeTimers()
      const onClose = vi.fn()

      render(<StrictMode><Toast title="Saved" ttl={1000} onClose={onClose} /></StrictMode>)

      act(() => vi.advanceTimersByTime(1000))
      expect(onClose).not.toHaveBeenCalled()

      act(() => vi.advanceTimersByTime(600))
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('never closes after it has unmounted', () => {
      vi.useFakeTimers()
      const onClose = vi.fn()

      const { unmount } = render(<Toast title="Saved" ttl={1000} onClose={onClose} />)

      act(() => vi.advanceTimersByTime(1000))
      unmount()
      act(() => vi.advanceTimersByTime(600))

      expect(onClose).not.toHaveBeenCalled()
    })

    it('calls the latest onClose', () => {
      vi.useFakeTimers()
      const first = vi.fn()
      const latest = vi.fn()

      const { rerender } = render(<Toast title="Saved" ttl={1000} onClose={first} />)
      rerender(<Toast title="Saved" ttl={1000} onClose={latest} />)

      act(() => vi.advanceTimersByTime(1600))

      expect(first).not.toHaveBeenCalled()
      expect(latest).toHaveBeenCalledTimes(1)
    })
  })
})
