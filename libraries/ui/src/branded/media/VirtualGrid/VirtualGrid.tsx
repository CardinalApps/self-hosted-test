import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'

import { useVirtualPaging, useVirtualRows } from '../../../hooks/useVirtualRows'
import type { InfinitePages, VirtualPagingOptions } from '../../../hooks/useVirtualRows'
import { GridSkeleton, gridGaps, posterGridColumns } from '../PosterGrid'
import type { GridShape } from '../PosterGrid'
import { enter, staggerCols } from '../../shell/Motion'

export type VirtualGridProps<T> = {
  // Where the grid's place is kept in the `layout` slice's virtual views, to come back to.
  virtualViewName: string,
  shape: GridShape,
  // An RTK infinite query's data: the window of pages it holds, anywhere in the list.
  data: InfinitePages<T> | undefined,
  paging: VirtualPagingOptions,
  // One cell's content, usually a PosterCard. A cell whose page hasn't come shows a skeleton card.
  renderItem: (item: T, index: number) => ReactNode,
  // That skeleton card, when the shape's default doesn't match the cards. It also sets the row height.
  placeholder?: ReactNode,
  'aria-labelledby'?: string,
  'aria-label'?: string,
  'data-testid'?: string,
}

type Layout = { columns: number, rowGap: number, rowHeight: number }

const steps: Record<string, (columns: number) => number> = {
  ArrowLeft: () => -1,
  ArrowRight: () => 1,
  ArrowUp: (n) => -n,
  ArrowDown: (n) => n,
}

// The pinned navigation covers the top of the window, so a row scrolled up to meet the keyboard stops under it.
const headerBottom = () => Math.max(document.querySelector('[data-slot="app-pinned"]')?.getBoundingClientRect().bottom ?? 0, 0)

/*
  PosterGrid's rows for a library of any length: only the rows near the screen are in the page, and
  the query keeps a page either side of them. The page scrolls, not the grid. The arrow keys move
  focus card to card as PosterGrid's do, bringing a row in as they reach it.
*/
export function VirtualGrid<T>({
  virtualViewName, shape, data, paging, renderItem, placeholder,
  'aria-labelledby': labelledBy, 'aria-label': label, 'data-testid': testId,
}: VirtualGridProps<T>) {
  const container = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<number | null>(null)
  const [layout, setLayout] = useState<Layout>({ columns: 1, rowGap: 0, rowHeight: 0 })
  const [scrollMargin, setScrollMargin] = useState(0)

  const rows = useVirtualRows({ virtualViewName, data, itemsPerRow: layout.columns })
  const { totalItems } = rows
  const { columns } = layout
  const gaps = gridGaps(shape)
  const skeleton = placeholder ?? <GridSkeleton shape={shape} />

  const virtualizer = useWindowVirtualizer({
    count: rows.numRows,
    estimateSize: () => layout.rowHeight || 1,
    overscan: 2,
    gap: layout.rowGap,
    scrollMargin,
    onChange: rows.onChange,
  })

  useVirtualPaging(virtualizer, rows, paging)

  // The column count, row gap and a card's height, from a hidden row laid out as PosterGrid's.
  useLayoutEffect(() => {
    const el = probe.current
    if (!el) {
      return undefined
    }
    const read = () => {
      const style = getComputedStyle(el)
      const next = {
        columns: style.gridTemplateColumns.split(' ').filter(Boolean).length || 1,
        rowGap: parseFloat(style.rowGap) || 0,
        rowHeight: el.getBoundingClientRect().height,
      }
      setLayout((was) => (was.columns === next.columns && was.rowGap === next.rowGap && was.rowHeight === next.rowHeight ? was : next))
    }
    read()
    if (typeof ResizeObserver === 'undefined') {
      return undefined
    }
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [shape])

  // Where the grid starts in the page, below the toolbar, which can wrap or grow.
  useLayoutEffect(() => {
    const top = container.current ? container.current.getBoundingClientRect().top + window.scrollY : 0
    if (Math.abs(top - scrollMargin) > 0.5) {
      setScrollMargin(top)
    }
  })

  useEffect(() => {
    virtualizer.measure()
  }, [layout])

  const focusItem = (index: number) => {
    const target = container.current?.querySelector(`[data-item="${index}"]`)?.querySelector<HTMLElement>('a, button, [tabindex]')
    target?.focus({ preventScroll: true })
    return Boolean(target)
  }

  /* A card asked for before its row was in the page takes focus once it is. Until then, the card
     that had focus can leave the page with its row: focus would fall to the body and the next arrow
     key would never reach the grid, so the grid holds it meanwhile. */
  useEffect(() => {
    if (pendingFocus.current === null) {
      return
    }
    if (focusItem(pendingFocus.current)) {
      pendingFocus.current = null
    } else if (!container.current?.contains(document.activeElement)) {
      container.current?.focus({ preventScroll: true })
    }
  })

  const reveal = (rowIndex: number) => {
    const row = virtualizer.measurementsCache[rowIndex]
    if (!row) {
      return
    }
    const top = headerBottom()
    if (row.start - window.scrollY < top) {
      window.scrollTo({ top: row.start - top })
    } else if (row.end - window.scrollY > window.innerHeight) {
      window.scrollTo({ top: row.end - window.innerHeight })
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = steps[event.key]
    const grid = container.current
    const active = document.activeElement as HTMLElement | null
    const cell = active?.closest<HTMLElement>('[data-item]')
    // While a target's row is still to mount, the grid itself may be holding focus.
    const waiting = pendingFocus.current !== null && active === grid
    if (!step || !grid || !(waiting || (cell && grid.contains(cell)))) {
      return
    }
    const rtl = getComputedStyle(grid).direction === 'rtl' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    // A key pressed before the last target's row mounted steps from that target, not from the stale focus.
    const from = pendingFocus.current ?? Number(cell?.dataset.item)
    const next = from + (rtl ? -1 : 1) * step(columns)
    if (next < 0 || next >= totalItems) {
      return
    }
    event.preventDefault()
    pendingFocus.current = null
    reveal(Math.floor(next / columns))
    if (!focusItem(next)) {
      pendingFocus.current = next
    }
  }

  const cells = (rowIndex: number) => {
    const items = rows.getRowItems(rowIndex)
    const first = rowIndex * columns
    return Array.from({ length: Math.min(columns, totalItems - first) }, (_, i) => {
      const index = first + i
      return (
        <div key={index} role="listitem" aria-posinset={index + 1} aria-setsize={totalItems} data-item={index} className={`min-w-0 ${enter}`}>
          {items[i] === undefined ? skeleton : renderItem(items[i], index)}
        </div>
      )
    })
  }

  return (
    <div
      ref={container}
      role="list"
      aria-labelledby={labelledBy}
      aria-label={label}
      data-slot="virtual-grid"
      data-testid={testId}
      data-columns={columns}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="relative outline-none"
      // eslint-disable-next-line no-restricted-syntax -- runtime virtual geometry, not a token
      style={{ height: `${virtualizer.getTotalSize()}px` }}
    >
      <div ref={probe} aria-hidden="true" className={`pointer-events-none invisible absolute inset-x-0 top-0 grid ${gaps.x} ${gaps.y} ${posterGridColumns[shape]}`}>
        {skeleton}
      </div>
      {virtualizer.getVirtualItems().map((row) => (
        <div
          key={row.key}
          ref={virtualizer.measureElement}
          role="none"
          data-index={row.index}
          className={`absolute inset-x-0 top-0 grid ${gaps.x} ${posterGridColumns[shape]} ${staggerCols}`}
          // Runtime virtual geometry, not a token, and the row's step in an entrance.
          // eslint-disable-next-line no-restricted-syntax -- runtime virtual geometry, not a token
          style={{ transform: `translateY(${row.start - scrollMargin}px)`, '--enter-row': Math.min(row.index, 4) / 2 } as CSSProperties}
        >
          {cells(row.index)}
        </div>
      ))}
    </div>
  )
}
