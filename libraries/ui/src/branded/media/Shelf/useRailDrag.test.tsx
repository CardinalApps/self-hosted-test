import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { useRailDrag } from './useRailDrag'

const Rail = ({ onOpen }: { onOpen: () => void }) => {
  const rail = useRef<HTMLUListElement>(null)
  const drag = useRailDrag(rail)

  return (
    <ul ref={rail} data-testid="rail" {...drag}>
      <li><button type="button" onClick={onOpen}>Card</button></li>
    </ul>
  )
}

const press = (target: Element, pointerType = 'mouse') => fireEvent.pointerDown(target, { pointerId: 1, pointerType, button: 0, clientX: 200 })
const moveTo = (target: Element, clientX: number) => fireEvent.pointerMove(target, { pointerId: 1, clientX })
const lift = (target: Element) => fireEvent.pointerUp(target, { pointerId: 1 })

describe('useRailDrag', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    HTMLElement.prototype.scrollTo = vi.fn()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('lets a press that barely moved click the card', () => {
    const onOpen = vi.fn()
    render(<Rail onOpen={onOpen} />)
    const card = screen.getByRole('button')

    press(card)
    moveTo(card, 197)
    lift(card)
    fireEvent.click(card)

    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('swallows the click that ends a drag, and only that one', () => {
    const onOpen = vi.fn()
    render(<Rail onOpen={onOpen} />)
    const card = screen.getByRole('button')
    const rail = screen.getByTestId('rail')

    press(card)
    moveTo(card, 150)
    expect(rail.hasAttribute('data-dragging')).toBe(true)
    lift(card)
    fireEvent.click(card)

    expect(onOpen).not.toHaveBeenCalled()
    expect(rail.hasAttribute('data-dragging')).toBe(false)

    vi.runAllTimers()
    fireEvent.click(card)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('turns the snap back on once the fling has settled', () => {
    render(<Rail onOpen={() => undefined} />)
    const card = screen.getByRole('button')
    const rail = screen.getByTestId('rail')

    press(card)
    moveTo(card, 120)
    expect(rail.hasAttribute('data-flinging')).toBe(true)
    lift(card)
    fireEvent(rail, new Event('scrollend'))

    expect(rail.hasAttribute('data-flinging')).toBe(false)
  })

  it('leaves touch to the browser', () => {
    const onOpen = vi.fn()
    render(<Rail onOpen={onOpen} />)
    const card = screen.getByRole('button')

    press(card, 'touch')
    moveTo(card, 100)
    lift(card)
    fireEvent.click(card)

    expect(screen.getByTestId('rail').hasAttribute('data-dragging')).toBe(false)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})
