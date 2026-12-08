import { useRef, useEffect } from 'react'
import type { PropsWithChildren } from 'react'

import ContextMenu from './ContextMenu'
import useRightClickMenu from './useRightClickMenu'

type ContextMenuRightClickSurfaceProps = {
  className?: string,
  disabled?: boolean,
}

/**
 * When the user right clicks, a context menu will be built using all of the
 * layers found stacked in the DOM under the x,y of the click.
 */
const ContextMenuRightClickSurface = ({
  children,
  className,
  disabled,
  ...props
}: PropsWithChildren<ContextMenuRightClickSurfaceProps>) => {
  const domRef = useRef(null)
  const { open: showMenu, items: menuItems, x: posX, y: posY, hide } = useRightClickMenu(domRef, { disabled, menuSelector: '.context-menu' })

  /**
   * Listen for left-clicks on context menu items so we know to close the menu.
   */
  useEffect(() => {
    if (!domRef.current) return

    const leftClickHandler = (e) => {
      if (e.target.matches('.context-menu-group button')) {
        // So... this isn't great, but it's needed to prevent this function call
        // from removing the content menu item so quickly that the item's
        // callback function is removed from memory before it's supposed to run.
        //
        // FIXME: Refactor ContextMenu to use a react portal.
        setTimeout(() => {
          hide()
        }, 0)
      }
    }

    domRef.current.addEventListener('click', leftClickHandler)

    return () => {
      if (domRef.current) {
        domRef.current.removeEventListener('click', leftClickHandler)
      }
    }
  }, [])

  return (
    <div className={`context-menu-right-click-surface ${className}`} {...props} ref={domRef}>
      {!!showMenu && <ContextMenu items={menuItems} x={posX} y={posY} />}
      {children}
    </div>
  )
}

export default ContextMenuRightClickSurface
