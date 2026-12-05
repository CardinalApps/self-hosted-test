import { useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { Menu } from '@base-ui/react/menu'
import { MenuItem } from '@cardinalapps/branding/menu'

import useRightClickMenu, { CONTEXT_MENU_LAYER, useContextMenuLayer, useControlHeld } from '../../../components/interaction/ContextMenu/useRightClickMenu'
import type { MenuItemGroup } from '../../../components/interaction/ContextMenu/useRightClickMenu'

const MENU = '[data-slot="context-menu"]'

export type RightClickMenuProps = {
  // The app's own groups, offered on a right-click anywhere below.
  items: MenuItemGroup[],
  // While off (the custom context menu setting), the browser's own menu shows.
  disabled?: boolean,
  children: ReactNode,
}

/*
  The custom right-click menu, the legacy app's (`useRightClickMenu`): a right-click anywhere below
  opens the app's groups at the pointer in place of the browser's menu, while the setting is on.
  Holding Control shows the groups' names. A pick, Esc or a press outside closes it, and focus goes
  back where it was.
*/
export const RightClickMenu = ({ items, disabled, children }: RightClickMenuProps) => {
  const surface = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)
  useContextMenuLayer(layer, items)
  const menu = useRightClickMenu(surface, { disabled, menuSelector: MENU })
  const named = useControlHeld()

  const { x, y } = menu
  const anchor = useMemo(() => ({ getBoundingClientRect: () => DOMRect.fromRect({ x, y, width: 0, height: 0 }) }), [x, y])

  // What had focus before the right-click, which the menu's own handling keeps from moving.
  useEffect(() => {
    const el = surface.current
    const remember = (event: MouseEvent) => {
      if (event.button === 2) {
        returnTo.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
      }
    }
    el?.addEventListener('mousedown', remember, true)

    return () => el?.removeEventListener('mousedown', remember, true)
  }, [])

  return (
    <div ref={surface} className="contents">
      <div ref={layer} className={`${CONTEXT_MENU_LAYER} contents`}>
        {children}
      </div>
      <Menu.Root
        open={menu.open}
        onOpenChange={(open) => {
          if (!open) {
            menu.close()
          }
        }}
      >
        <Menu.Portal>
          <Menu.Positioner anchor={anchor} side="bottom" align="start" sideOffset={0} collisionPadding={8} className="z-(--layer-popup) outline-none">
            <Menu.Popup
              data-slot="context-menu"
              data-testid="context-menu"
              finalFocus={returnTo}
              className={[
                'flex min-w-[12rem] flex-col border-solid border-(length:--cb-rule-row) border-rule bg-surface-raised p-2xs text-text outline-none',
                'max-h-(--available-height) overflow-y-auto',
                'transition-opacity duration-fast ease-standard data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none',
              ].join(' ')}
            >
              {menu.items.map((group, index) => (
                <Menu.Group key={group.groupName ?? index} data-testid="context-menu-group" className="flex flex-col">
                  {named && group.groupName && (
                    <Menu.GroupLabel className="px-s pt-xs pb-2xs type-label text-label">{group.groupName}</Menu.GroupLabel>
                  )}
                  {group.items.map((item, at) => (
                    <MenuItem
                      key={item.label ?? at}
                      data-testid="context-menu-item"
                      onClick={() => item.onClick?.()}
                      className="min-h-[2.75rem] py-2xs type-body-s data-highlighted:bg-surface-hover data-highlighted:text-text"
                    >
                      {item.render ? item.render() : item.label}
                    </MenuItem>
                  ))}
                </Menu.Group>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  )
}
