import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'

import { useVirtualPaging, useVirtualRows } from '../../../../hooks/useVirtualRows'
import type { InfinitePages, VirtualPagingOptions } from '../../../../hooks/useVirtualRows'

export type VirtualListProps<T> = {
  // Where the list's place is kept in the `layout` slice's virtual views, to come back to.
  virtualViewName: string,
  // An RTK infinite query's data: the window of pages it holds, anywhere in the list.
  data: InfinitePages<T> | undefined,
  paging: VirtualPagingOptions,
  // One row's content, usually a TrackRow or an ArtistTile.
  renderItem: (item: T, index: number) => ReactNode,
  // A row whose page hasn't come yet, usually the row's skeleton. It also sets every row's height.
  placeholder: ReactNode,
  // Rows drawn beyond the screen each way.
  overscan?: number,
  'aria-labelledby'?: string,
  'aria-label'?: string,
  'data-testid'?: string,
}

const steps: Record<string, (page: number) => number> = {
  ArrowUp: () => -1,
  ArrowDown: () => 1,
  PageUp: (page) => -page,
  PageDown: (page) => page,
}

/*
  Home and End would scroll the window to an end of the list whose pages aren't loaded; the paging
  walks there a page at a time, so the rows stay placeholders for seconds (Home) or for good (End)
  and the focused row unmounts. Legacy's lists had no Home or End either, so from inside the list
  they do nothing.
*/
const inert = new Set(['Home', 'End'])

const edge = (selector: string, side: 'top' | 'bottom', fallback: number) => {
  const rect = document.querySelector(selector)?.getBoundingClientRect()
  return rect ? rect[side] : fallback
}

// The header and the player bar cover the window's ends, so a row brought into view stops clear of them.
const visibleBand = () => ({
  top: Math.max(edge('[data-slot="app-header"]', 'bottom', 0), 0),
  bottom: Math.min(edge('[data-slot="app-player"]', 'top', window.innerHeight), window.innerHeight),
})

const focusable = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'

/*
  A list of single-line rows of any length, over an RTK infinite query: only the rows near the
  screen are in the page, and the query keeps a page either side of them, as VirtualGrid does and
  with the same hooks, so a saved place and paging behave as the legacy lists do. The page scrolls,
  not the list. Every row is the placeholder's height. Up and Down move focus row to row, keeping
  to the same control (the play button, a link); Page Up and Page Down move a screenful; Home and
  End do nothing.
*/
export function VirtualList<T>({
  virtualViewName, data, paging, renderItem, placeholder, overscan = 8,
  'aria-labelledby': labelledBy, 'aria-label': label, 'data-testid': testId,
}: VirtualListProps<T>) {
  const container = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<{ index: number, slot: number } | null>(null)
  const [rowHeight, setRowHeight] = useState(0)
  const [scrollMargin, setScrollMargin] = useState(0)

  const rows = useVirtualRows({ virtualViewName, data, itemsPerRow: 1 })
  const { totalItems } = rows

  const virtualizer = useWindowVirtualizer({
    count: rows.numRows,
    estimateSize: () => rowHeight || 48,
    overscan,
    scrollMargin,
    onChange: rows.onChange,
  })

  useVirtualPaging(virtualizer, rows, paging)

  useLayoutEffect(() => {
    const el = probe.current
    if (!el) {
      return undefined
    }
    const read = () => {
      const next = el.getBoundingClientRect().height
      setRowHeight((was) => (Math.abs(was - next) < 0.5 ? was : next))
    }
    read()
    if (typeof ResizeObserver === 'undefined') {
      return undefined
    }
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Where the list starts in the page, below whatever the page puts above it.
  useLayoutEffect(() => {
    const top = container.current ? container.current.getBoundingClientRect().top + window.scrollY : 0
    if (Math.abs(top - scrollMargin) > 0.5) {
      setScrollMargin(top)
    }
  })

  useEffect(() => {
    virtualizer.measure()
  }, [rowHeight])

  const controlsOf = (index: number) => [...(container.current?.querySelector(`[data-item="${index}"]`)?.querySelectorAll<HTMLElement>(focusable) ?? [])]

  const focusItem = (index: number, slot: number) => {
    const controls = controlsOf(index)
    const target = controls[Math.min(slot, controls.length - 1)]
    target?.focus({ preventScroll: true })
    return Boolean(target)
  }

  useEffect(() => {
    if (pendingFocus.current && focusItem(pendingFocus.current.index, pendingFocus.current.slot)) {
      pendingFocus.current = null
    }
  })

  const reveal = (index: number) => {
    const start = scrollMargin + index * rowHeight
    const end = start + rowHeight
    const band = visibleBand()
    if (start - window.scrollY < band.top) {
      window.scrollTo({ top: start - band.top })
    } else if (end - window.scrollY > band.bottom) {
      window.scrollTo({ top: end - band.bottom })
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = steps[event.key]
    const active = document.activeElement as HTMLElement | null
    const cell = active?.closest<HTMLElement>('[data-item]')
    if (inert.has(event.key) && cell && !event.altKey && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      return
    }
    if (!step || !cell || !container.current?.contains(cell) || event.altKey || event.metaKey || event.ctrlKey) {
      return
    }
    const from = pendingFocus.current?.index ?? Number(cell.dataset.item)
    const slot = pendingFocus.current?.slot ?? Math.max(controlsOf(Number(cell.dataset.item)).indexOf(active as HTMLElement), 0)
    const band = visibleBand()
    const page = Math.max(Math.floor((band.bottom - band.top) / (rowHeight || 48)) - 1, 1)
    const next = Math.min(Math.max(from + step(page), 0), totalItems - 1)
    if (next === from) {
      return
    }
    event.preventDefault()
    pendingFocus.current = null
    reveal(next)
    if (!focusItem(next, slot)) {
      pendingFocus.current = { index: next, slot }
    }
  }

  return (
    <div
      ref={container}
      role="list"
      aria-labelledby={labelledBy}
      aria-label={label}
      data-slot="virtual-list"
      data-testid={testId}
      data-total={totalItems}
      onKeyDown={onKeyDown}
      className="relative"
      // eslint-disable-next-line no-restricted-syntax -- runtime virtual geometry, not a token
      style={{ height: `${virtualizer.getTotalSize()}px` }}
    >
      <div ref={probe} aria-hidden="true" className="pointer-events-none invisible absolute inset-x-0 top-0">
        {placeholder}
      </div>
      {virtualizer.getVirtualItems().map((row) => {
        const [item] = rows.getRowItems(row.index)
        return (
          <div
            key={row.key}
            role="listitem"
            aria-posinset={row.index + 1}
            aria-setsize={totalItems}
            data-item={row.index}
            className="absolute inset-x-0 top-0"
            // eslint-disable-next-line no-restricted-syntax -- runtime virtual geometry, not a token
            style={{ transform: `translateY(${row.start - scrollMargin}px)` } as CSSProperties}
          >
            {item === undefined ? placeholder : renderItem(item, row.index)}
          </div>
        )
      })}
    </div>
  )
}
