import { Profiler, StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import ContextMenuDOMLayer, { type MenuItemGroup } from './ContextMenuDOMLayer'
import ContextMenuRightClickSurface from './ContextMenuRightClickSurface'

afterEach(cleanup)

const group = (label: string): MenuItemGroup => ({ items: [{ label, onClick: () => {} }] })

const rightClick = (el: Element) => fireEvent.mouseDown(el, { which: 3, button: 2 })

const Surface = ({ items, onRender = () => {} }: { items: MenuItemGroup, onRender?: () => void }) => (
  <StrictMode>
    <Profiler id="surface" onRender={onRender}>
      <ContextMenuRightClickSurface>
        <ContextMenuDOMLayer items={items}>
          <span>Track</span>
        </ContextMenuDOMLayer>
      </ContextMenuRightClickSurface>
    </Profiler>
  </StrictMode>
)

describe('ContextMenuRightClickSurface', () => {
  it('opens on a right click and closes on a click outside the menu', () => {
    render(<Surface items={group('Play next')} />)

    rightClick(screen.getByText('Track'))
    expect(screen.getByText('Play next')).toBeTruthy()

    fireEvent.mouseDown(document.body)
    expect(screen.queryByText('Play next')).toBeNull()
  })

  it('leaves the app alone on clicks once its menu has closed', () => {
    const onRender = vi.fn()
    render(<Surface items={group('Play next')} onRender={onRender} />)

    rightClick(screen.getByText('Track'))
    fireEvent.mouseDown(document.body)
    onRender.mockClear()

    fireEvent.mouseDown(document.body)
    fireEvent.mouseDown(document.body)

    expect(onRender).not.toHaveBeenCalled()
  })
})

describe('ContextMenuDOMLayer', () => {
  it('offers the items it was last given', () => {
    const { rerender } = render(<Surface items={group('Play next')} />)
    rerender(<Surface items={group('Add to playlist')} />)

    rightClick(screen.getByText('Track'))

    expect(screen.getByText('Add to playlist')).toBeTruthy()
    expect(screen.queryByText('Play next')).toBeNull()
  })
})
