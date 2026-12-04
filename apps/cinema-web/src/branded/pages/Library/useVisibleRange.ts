import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

export type VisibleRange = {
  // 1-based, as "Showing 13–24 of 1,204" counts.
  from: number,
  to: number,
  // The toolbar has scrolled away: the range shows in a pill instead.
  scrolled: boolean,
}

const headerBottom = () => document.querySelector('[data-slot="app-header"]')?.getBoundingClientRect().bottom ?? 0

/*
  Which cards of the grid are on screen, by whole rows, and whether the toolbar has gone under the
  header. Read from the layout on scroll and resize, so it holds at every width and column count.
*/
export const useVisibleRange = (grid: RefObject<HTMLElement | null>, toolbar: RefObject<HTMLElement | null>, total: number, ready: boolean): VisibleRange => {
  const [range, setRange] = useState<VisibleRange>({ from: 1, to: 0, scrolled: false })

  useEffect(() => {
    if (!ready) {
      return undefined
    }
    let frame = 0

    const measure = () => {
      frame = 0
      const list = grid.current?.querySelector('ul')
      const first = list?.firstElementChild
      if (!list || !first || !total) {
        return
      }
      const style = getComputedStyle(list)
      const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length || 1
      const rowGap = parseFloat(style.rowGap) || 0
      const pitch = first.getBoundingClientRect().height + rowGap
      const top = list.getBoundingClientRect().top
      const viewTop = Math.max(headerBottom(), 0)
      const rows = Math.ceil(total / columns)
      const firstRow = Math.min(rows - 1, Math.max(0, Math.floor((viewTop - top + rowGap) / pitch)))
      const lastRow = Math.min(rows - 1, Math.max(firstRow, Math.floor((window.innerHeight - top - 1) / pitch)))
      const scrolled = (toolbar.current?.getBoundingClientRect().bottom ?? 0) < viewTop
      const next = { from: firstRow * columns + 1, to: Math.min(total, (lastRow + 1) * columns), scrolled }
      setRange((was) => (was.from === next.from && was.to === next.to && was.scrolled === next.scrolled ? was : next))
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure) }

    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [grid, toolbar, total, ready])

  return range
}
