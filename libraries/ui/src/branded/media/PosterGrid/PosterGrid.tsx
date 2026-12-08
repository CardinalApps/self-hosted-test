import { Children, useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { Skeleton } from '@cardinalapps/branding/skeleton'

import { PosterCardSkeleton } from '../PosterCard'
import type { PosterShape } from '../PosterCard'
import { enter, staggerCols } from '../../shell/Motion'

// A poster's shape, or `square` for album covers with their captions beneath.
export type GridShape = PosterShape | 'square'

export type PosterGridProps = {
  shape: GridShape,
  // One element per card, usually a PosterCard.
  children?: ReactNode,
  // Its cards haven't come yet: a screenful of skeleton cards stands in.
  loading?: boolean,
  // The skeleton card, when the shape's default doesn't match the cards.
  placeholder?: ReactNode,
  // Names the grid for assistive technology: the page's heading, usually.
  'aria-labelledby'?: string,
  'aria-label'?: string,
  'data-testid'?: string,
}

/*
  The column width. A phone fits three posters, two stills or two covers across; from tablet width
  up a card is never narrower than its minimum, and as many fit as the row holds.
*/
export const posterGridColumns: Record<GridShape, string> = {
  portrait: 'grid-cols-3 sm:grid-cols-4 md:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]',
  landscape: 'grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]',
  square: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]',
}

export const posterGridGaps = { x: 'gap-x-xs md:gap-x-s', y: 'gap-y-s md:gap-y-m' }

// Covers carry their captions beneath them, so their rows sit as far apart as their columns.
const squareGaps = { x: 'gap-x-s md:gap-x-m', y: 'gap-y-s md:gap-y-m' }

export const gridGaps = (shape: GridShape) => (shape === 'square' ? squareGaps : posterGridGaps)

// A square cover with a title and an artist line under it.
const SquareCardSkeleton = () => (
  <span data-slot="square-card-skeleton" aria-hidden="true" className="flex min-w-0 flex-col">
    <Skeleton className="block aspect-media-square w-full" />
    <span className="mt-2xs flex flex-col gap-2xs">
      <Skeleton className="block h-[1em] w-3/4 type-body" />
      <Skeleton className="block h-[1em] w-1/2 type-body-s" />
    </span>
  </span>
)

export const GridSkeleton = ({ shape }: { shape: GridShape }) => (
  shape === 'square' ? <SquareCardSkeleton /> : <PosterCardSkeleton shape={shape} />
)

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
export const PosterGrid = ({ shape, children, loading, placeholder, 'aria-labelledby': labelledBy, 'aria-label': label, 'data-testid': testId }: PosterGridProps) => {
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
      className={`m-0 grid list-none p-0 ${gridGaps(shape).x} ${gridGaps(shape).y} ${posterGridColumns[shape]} ${staggerCols}`}
    >
      {loading
        ? Array.from({ length: SKELETONS }, (_, i) => <li key={i} className={enter}>{placeholder ?? <GridSkeleton shape={shape} />}</li>)
        : Children.map(children, (child) => child && <li className={`min-w-0 ${enter}`}>{child}</li>)}
    </ul>
  )
}
