import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

import Carousel from './Carousel'

const { emblaApi } = vi.hoisted(() => {
  const listeners: Record<string, Set<() => void>> = {}

  return {
    emblaApi: {
      listeners,
      on: (event: string, handler: () => void) => {
        (listeners[event] ??= new Set()).add(handler)
      },
      off: (event: string, handler: () => void) => {
        listeners[event]?.delete(handler)
      },
      emit: (event: string) => listeners[event]?.forEach((handler) => handler()),
      scrollSnapList: () => [0, 1],
      selectedScrollSnap: () => 0,
      scrollPrev: () => {},
      scrollNext: () => {},
    },
  }
})

vi.mock('embla-carousel-react', () => ({
  default: () => [() => {}, emblaApi],
}))

vi.mock('embla-carousel-wheel-gestures', () => ({
  WheelGesturesPlugin: () => ({}),
}))

afterEach(() => {
  cleanup()
  Object.values(emblaApi.listeners).forEach((handlers) => handlers.clear())
})

describe('Carousel', () => {
  it('reports a slide change once, with the latest controls', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <StrictMode>
        <Carousel items={['a', 'b']} maxPages={2} onChange={onChange} />
      </StrictMode>,
    )
    rerender(
      <StrictMode>
        <Carousel items={['a', 'b', 'c']} maxPages={3} onChange={onChange} />
      </StrictMode>,
    )
    onChange.mockClear()

    act(() => emblaApi.emit('select'))

    expect(onChange).toHaveBeenCalledTimes(1)
    const { container } = render(<>{onChange.mock.calls[0][0].pagination()}</>)
    expect(container.textContent).toBe('1 / 3')
  })

  it('stops listening for slide changes once unmounted', () => {
    const onChange = vi.fn()
    const { unmount } = render(<Carousel items={['a', 'b']} maxPages={2} onChange={onChange} />)
    unmount()
    onChange.mockClear()

    emblaApi.emit('select')

    expect(onChange).not.toHaveBeenCalled()
  })
})
