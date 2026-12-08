import { useVirtualizer } from '@tanstack/react-virtual'
import type { RefObject } from 'react'

type ActiveRowsOptions = {
  // Every row is pinned to this height, which lets the range come from the scroll offset alone.
  rowHeight: number,
  // Rows kept loaded on each side of the viewport, so a flick lands on real rows.
  overscan?: number,
  // Until the scroller has been measured no range is known, so this many rows load from the top.
  initial?: number,
}

/**
 * Which rows of a fully mounted list sit near the viewport. A reorderable list needs every row
 * mounted to measure the layout it drags against, which rules out a virtualizer that unmounts
 * rows; so the virtualizer is used only to read the range, and a row outside it renders a cheap
 * placeholder of the same height. The list doesn't scroll itself: `scrollRef` is the element that
 * does, and the list's own offset inside it is the margin.
 */
export const useActiveRows = (
  scrollRef: RefObject<HTMLElement | null>,
  listRef: RefObject<HTMLElement | null>,
  count: number,
  { rowHeight, overscan = 8, initial = 16 }: ActiveRowsOptions,
) => {
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  })
  const active = new Set(virtualizer.getVirtualItems().map((row) => row.index))

  return (index: number) => (active.size ? active.has(index) : index < initial)
}
