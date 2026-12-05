import { Children, useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

import { PosterCardSkeleton } from '../PosterCard'
import type { PosterShape } from '../PosterCard'

export type PosterGridProps = {
  shape: PosterShape,
  // One element per card, usually a PosterCard.
  children?: ReactNode,
  // Its cards haven't come yet: a screenful of skeleton cards stands in.
  loading?: boolean,
  // Names the grid for assistive technology: the page's heading, usually.
  'aria-labelledby'?: string,
  'aria-label'?: string,
  'data-testid'?: string,
}

// The TV's six posters or four stills across at 1920, fewer as the screen narrows.
export const posterGridColumns: Record<PosterShape, string> = {
  portrait: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6',
  landscape: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4',
}

export const posterGridGaps = { x: 'gap-x-xs md:gap-x-s', y: 'gap-y-m md:gap-y-l' }

const SKELETONS = 18

const steps: Record<string, (columns: number) => number> = {
  ArrowLeft: () => -1,
  ArrowRight: () => 1,
  ArrowUp: (n) => -n,
  ArrowDown: (n) => n,
}

/*
  A library's cards in rows, as the Movies and TV pages lay them out. The arrow keys move focus
  card to card, Up and Down a row at a time.
*/
export const PosterGrid = ({ shape, children, loading, 'aria-labelledby': labelledBy, 'aria-label': label, 'data-testid': testId }: PosterGridProps) => {
  const grid = useRef<HTMLUListElement>(null)

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const step = steps[event.key]
    const el = grid.current
    if (!step || !el) {
      return
    }
    const items = [...el.children] as HTMLElement[]
    const at = items.findIndex((item) => item.contains(document.activeElement))
    if (at < 0) {
      return
    }
    const count = getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length || 1
    const rtl = getComputedStyle(el).direction === 'rtl' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    const next = items[at + (rtl ? -1 : 1) * step(count)]?.querySelector<HTMLElement>('a, button, [tabindex]')
    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  return (
    <ul
      ref={grid}
      data-slot="poster-grid"
      data-testid={testId}
      aria-labelledby={labelledBy}
      aria-label={label}
      aria-busy={loading || undefined}
      onKeyDown={onKeyDown}
      className={`m-0 grid list-none p-0 ${posterGridGaps.x} ${posterGridGaps.y} ${posterGridColumns[shape]}`}
    >
      {loading
        ? Array.from({ length: SKELETONS }, (_, i) => <li key={i}><PosterCardSkeleton shape={shape} /></li>)
        : Children.map(children, (child) => child && <li className="min-w-0">{child}</li>)}
    </ul>
  )
}
