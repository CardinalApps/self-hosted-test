import type { PropsWithChildren } from 'react'

import type { MenuItemGroup } from './ContextMenuDOMLayer'

import { useControlHeld } from './useRightClickMenu'

import './ContextMenu.css'

type ContextMenuProps = {
  items: MenuItemGroup | MenuItemGroup[],
  x?: number,
  y?: number,
}

/**
 * A context menu meant to be shown on right click or maybe after a button
 * click.
 *
 * @param {Array} items - An array of menu items. Overrides the generated menu
 * from onElement if both props are given.
 * @param {Number} x - The desired top-left X coordinate on the page. Will
 * automatically be adjusted if it doesn't leave enough room to open the menu.
 * @param {Number} y - The desired top-left Y coordinate on the page. Will
 * automatically be adjusted if it doesn't leave enough room to open the menu.
 */
const ContextMenu = ({
  items,
  x,
  y,
}: PropsWithChildren<ContextMenuProps>) => {
  const showGroupLabels = useControlHeld()

  if (!Array.isArray(items)) {
    items = [items]
  }

  const handleMenuItemClick = (menuItem) => {
    if (menuItem?.onClick) {
      menuItem.onClick()
    }
  }

  return (
    <div className="context-menu" style={{ top: y, left: x }}>
      {items.map((itemGroup, index) => {
        return (
          <div key={itemGroup?.groupName || index} className="context-menu-group">
            {showGroupLabels && itemGroup?.groupName && <p className="context-menu-group-name">{itemGroup.groupName}</p>}
            {!!itemGroup?.items?.length && (
              <ol>
                {itemGroup.items.map((menuItem, index) => {
                  return (
                    <li
                      key={menuItem?.label || index}
                      onClick={menuItem?.onClick ? () => handleMenuItemClick(menuItem) : undefined}
                    >
                      <button type="button">{menuItem?.render ? menuItem.render() : menuItem?.label}</button>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        )
      })}
    </div>
  )
}

export default ContextMenu
