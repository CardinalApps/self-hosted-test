import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

import { captureFeature, TelemetryFeature } from '../../../lib/telemetry'

import type { MenuItemGroup } from './ContextMenuDOMLayer'

export type { MenuItem, MenuItemGroup } from './ContextMenuDOMLayer'

// The class that marks an element as a layer of menu items; the items hang off the element itself.
export const CONTEXT_MENU_LAYER = 'context-menu-dom-layer'

type LayerElement = HTMLElement & { _cardinalContextMenuItems?: MenuItemGroup | MenuItemGroup[] }

/**
 * Saves a layer's menu items on its DOM node. The node itself carries them because function
 * references would be lost during serialization with a data-* attribute. The node must have the
 * `CONTEXT_MENU_LAYER` class.
 */
export const useContextMenuLayer = (ref: RefObject<HTMLElement | null>, items?: MenuItemGroup | MenuItemGroup[]) => {
  useEffect(() => {
    if (ref.current) {
      (ref.current as LayerElement)._cardinalContextMenuItems = items
    }
  }, [items])
}

/**
 * The menu items for a right-click on `target`: every layer stacked in the DOM above it, nearest first.
 */
export const menuItemsAt = (target: EventTarget | null): MenuItemGroup[] => {
  const el = target as Element
  const nodes: unknown[] = [el]
  let parent = el?.parentElement
  while ((parent as unknown) !== document && parent?.parentElement) {
    nodes.push(parent)
    parent = parent.parentElement
  }
  nodes.push(top)

  return nodes
    .filter((node): node is LayerElement => ((node as Element)?.matches ? (node as Element).matches(`.${CONTEXT_MENU_LAYER}`) : false))
    .map((node) => node?._cardinalContextMenuItems)
    .filter((items): items is MenuItemGroup | MenuItemGroup[] => !!items)
    .flatMap((items) => items)
}

type RightClickMenuOptions = {
  disabled?: boolean,
  // Matches the open menu, so a press inside it doesn't close it, and so it can be kept in the viewport.
  menuSelector: string,
}

/**
 * The custom right-click menu over a surface: a right-click anywhere under `surfaceRef` builds the
 * menu from the layers stacked at that point (`useContextMenuLayer`) and opens it there, instead of
 * the browser's. A press outside the menu closes it, and an open menu is kept inside the viewport.
 * A right-click with no layer under it is left to the browser.
 */
const useRightClickMenu = (surfaceRef: RefObject<HTMLElement | null>, { disabled, menuSelector }: RightClickMenuOptions) => {
  const [items, setItems] = useState<MenuItemGroup[]>([])
  const [open, setOpen] = useState(false)
  const [x, setX] = useState(10)
  const [y, setY] = useState(10)

  /**
   * Closes the current right-click menu. Will not close other ContextMenu instances.
   */
  const close = () => {
    setX(10)
    setY(10)
    setItems([])
    setOpen(false)
  }

  /**
   * Listen for right-clicks on this surface.
   */
  useEffect(() => {
    if (disabled) return
    if (!surfaceRef.current) return

    const surface = surfaceRef.current
    const contextmenuHandler = (e: Event) => e.preventDefault()
    const rightClickHandler = (e: MouseEvent) => {
      if (e.which !== 3) return
      const found = menuItemsAt(e.target)
      if (found.length) {
        e.preventDefault()
        e.stopPropagation()
        setX(e.x)
        setY(e.y)
        setItems(found)
        setOpen(true)
        captureFeature(TelemetryFeature.CONTEXT_MENU_OPENED)
      }
    }

    surface.addEventListener('mousedown', rightClickHandler)
    surface.addEventListener('contextmenu', contextmenuHandler)

    return () => {
      surface.removeEventListener('mousedown', rightClickHandler)
      surface.removeEventListener('contextmenu', contextmenuHandler)
    }
  }, [disabled])

  useEffect(() => {
    if (!open) return

    const clickOutsideToCloseHandler = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.(menuSelector)) return
      close()
    }

    document.addEventListener('mousedown', clickOutsideToCloseHandler)

    return () => {
      document.removeEventListener('mousedown', clickOutsideToCloseHandler)
    }
  }, [open])

  /**
   * Ensure that the menu stays within the bounds of the viewport.
   */
  useEffect(() => {
    if (open) {
      const box = document.querySelector(menuSelector)?.getBoundingClientRect()
      if (!box) return

      if (box.bottom > window.innerHeight) {
        setY(window.innerHeight - box.height)
      }

      if (box.right > window.innerWidth) {
        setX(window.innerWidth - box.width)
      }
    }
  })

  return { open, items, x, y, close, hide: () => setOpen(false) }
}

/**
 * Whether the Control key is held: the menu shows its group names meanwhile.
 */
export const useControlHeld = () => {
  const [held, setHeld] = useState(false)

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') {
        setHeld(true)
      }
    }
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'Control') {
        setHeld(false)
      }
    }

    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)

    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
    }
  }, [])

  return held
}

export default useRightClickMenu
