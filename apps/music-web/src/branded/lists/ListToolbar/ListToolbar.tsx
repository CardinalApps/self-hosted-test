import type { ReactNode } from 'react'
import { CaretDownIcon, Icon } from '@cardinalapps/branding/icon'
import { Menu, MenuContent, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from '@cardinalapps/branding/menu'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import type { ToolbarValues } from '@cardinalapps/ui/src/components/interaction/Toolbar/useToolbarState'

import { ArrowCounterClockwiseIcon, SortAscendingIcon, SortDescendingIcon } from './glyphs'
import strings from './i18n'

type Order = 'ASC' | 'DESC'

export type ListToolbarProps = {
  // A legacy toolbar's saved values and writes, from `useToolbarState` (or `useMusicInfiniteList`).
  toolbar: {
    values: ToolbarValues | undefined,
    set: (slug: string, value: unknown) => void,
    reset: () => void,
  },
  // What the values fall back to before the store is seeded.
  defaults: ToolbarValues,
  // A quiet count before the controls, e.g. "24,166 tracks".
  count?: ReactNode,
  // The "order by" choices. Given, sort is one menu (order by, direction, reset); without, a
  // direction toggle and a reset button.
  orderBy?: { id: string, label: string }[],
  // What each direction is called here: "Newest first". Ascending and descending by default.
  directions?: Partial<Record<Order, string>>,
  'data-testid'?: string,
}

const quiet = `flex h-[2.75rem] min-w-[2.75rem] shrink-0 cursor-pointer items-center justify-center gap-2xs border-0 bg-transparent px-xs type-body-s text-text-body transition-colors duration-fast ease-standard hover:bg-surface-hover hover:text-text data-popup-open:bg-surface-hover data-popup-open:text-text motion-reduce:transition-none ${focusRing}`

const menuItems = '[&_[data-highlighted]]:bg-surface-hover [&_[data-highlighted]]:text-text [&_[data-slot=menu-item]]:type-body-s [&_[data-slot=menu-radio-item]]:type-body-s'

/*
  A list page's few controls, at the end of its title line and nearly invisible at rest: a count,
  then the sort as one quiet control. The values are a legacy toolbar's, in the store under its
  name, so the legacy build sorts the same.
*/
export const ListToolbar = ({ toolbar, defaults, count, orderBy, directions, 'data-testid': testId = 'list-toolbar' }: ListToolbarProps) => {
  const t = useStrings(strings)
  const values = { ...defaults, ...toolbar.values }
  const order: Order = values.order === 'DESC' ? 'DESC' : 'ASC'
  const directionLabel = (o: Order) => directions?.[o] ?? t(o === 'ASC' ? 'list-toolbar.order.asc' : 'list-toolbar.order.desc')
  const OrderIcon = order === 'ASC' ? SortAscendingIcon : SortDescendingIcon
  const by = orderBy?.find((option) => option.id === values.orderBy) ?? orderBy?.[0]

  // A new order starts from the top, where its first page is.
  const set = (slug: string, value: unknown) => {
    toolbar.set(slug, value)
    window.scrollTo({ top: 0 })
  }
  const reset = () => {
    toolbar.reset()
    window.scrollTo({ top: 0 })
  }

  return (
    <div role="toolbar" aria-label={t('list-toolbar.label')} data-testid={testId} data-order={order} data-order-by={by?.id} className="-me-xs flex min-w-0 items-center gap-2xs">
      {count !== undefined && (
        <span data-testid="list-toolbar-count" className="me-xs truncate type-body-s tabular-nums text-text-soft">{count}</span>
      )}

      {orderBy && by
        ? (
          <Menu>
            <MenuTrigger
              data-testid="list-toolbar-sort"
              aria-label={t('list-toolbar.sort.label', { by: by.label, direction: directionLabel(order) })}
              className={quiet}
            >
              <Icon icon={OrderIcon} className="shrink-0 text-[1.25em]" />
              <span className="truncate">{by.label}</span>
              <Icon icon={CaretDownIcon} className="shrink-0 text-text-soft" />
            </MenuTrigger>
            <MenuContent align="end" data-testid="list-toolbar-sort-menu" className={`w-[min(calc(100vw-2*var(--cb-space-s)),16rem)] ${menuItems}`}>
              <MenuRadioGroup label={t('list-toolbar.sort.by')} value={by.id} onValueChange={(id) => set('orderBy', id)}>
                {orderBy.map((option) => (
                  <MenuRadioItem key={option.id} value={option.id} closeOnClick data-testid="list-toolbar-order-by" data-option={option.id}>
                    {option.label}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
              <MenuSeparator />
              <MenuRadioGroup label={t('list-toolbar.order')} value={order} onValueChange={(o) => set('order', o)}>
                {(['ASC', 'DESC'] as const).map((o) => (
                  <MenuRadioItem key={o} value={o} closeOnClick data-testid="list-toolbar-order" data-option={o}>
                    {directionLabel(o)}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
              <MenuSeparator />
              <MenuItem onClick={reset} data-testid="list-toolbar-reset">{t('list-toolbar.reset')}</MenuItem>
            </MenuContent>
          </Menu>
        )
        : (
          <>
            <button
              type="button"
              data-testid="list-toolbar-order-toggle"
              aria-label={t('list-toolbar.order.toggle', { direction: directionLabel(order) })}
              onClick={() => set('order', order === 'ASC' ? 'DESC' : 'ASC')}
              className={quiet}
            >
              <Icon icon={OrderIcon} className="shrink-0 text-[1.25em]" />
              <span aria-hidden="true" className="truncate">{directionLabel(order)}</span>
            </button>
            <button
              type="button"
              data-testid="list-toolbar-reset"
              aria-label={t('list-toolbar.reset.label')}
              title={t('list-toolbar.reset.label')}
              onClick={reset}
              className={quiet}
            >
              <Icon icon={ArrowCounterClockwiseIcon} className="shrink-0 text-[1.25em]" />
            </button>
          </>
        )}
    </div>
  )
}
