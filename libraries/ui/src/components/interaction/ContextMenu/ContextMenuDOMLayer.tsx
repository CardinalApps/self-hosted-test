import { useRef } from 'react'
import type { CSSProperties, PropsWithChildren, ReactNode } from 'react'

import { CONTEXT_MENU_LAYER, useContextMenuLayer } from './useRightClickMenu'

import './ContextMenu.css'

export type MenuItem = {
  label?: string,
  onClick?: () => void,
  render?: () => ReactNode,
}

export type MenuItemGroup = {
  groupName?: string,
  items: MenuItem[],
}

export type ContextMenuDOMLayerProps = {
  items?: MenuItemGroup | Array<MenuItemGroup>,
  className?: string,
  style?: CSSProperties,
}

/**
 * Saves menu items directly in the DOM.
 *
 * @param {Element} items - Menu items that this layer inserts into the context
 * menu.
 */
const ContextMenuDOMLayer = ({
  items,
  className,
  children,
  ...props
}: PropsWithChildren<ContextMenuDOMLayerProps>) => {
  const domRef = useRef(null)

  useContextMenuLayer(domRef, items)

  return (
    <div className={`${CONTEXT_MENU_LAYER} ${className}`} {...props} ref={domRef}>
      {children}
    </div>
  )
}

export default ContextMenuDOMLayer
