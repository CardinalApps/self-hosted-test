import { Children, useCallback, useEffect, useId, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent, ReactNode } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { Icon, CaretLeftIcon, CaretRightIcon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'

import { useStrings } from '../../../hooks/useStrings'
import { bleed } from '../../shell/Layout'
import { enter, staggerCols } from '../../shell/Motion'
import { PosterCardSkeleton } from '../PosterCard'
import type { PosterShape } from '../PosterCard'

import strings from './i18n'
import { useRailDrag } from './useRailDrag'

// A card's shape, and `square` for album covers.
export type ShelfShape = PosterShape | 'square'

export type ShelfProps = {
  title: string,
  // The shape of the cards on it, which sets how many fit across.
  shape: ShelfShape,
  // Column widths of the rail's own in place of the shape's, for items that aren't cards (columns of rows).
  columns?: string,
  /*
    Where Left and Right land in the next item: its `first` control (a card's link), or the `same`
    one as in this item (a row in a column of rows).
  */
  focus?: 'first' | 'same',
  // One element per card, usually a PosterCard.
  children?: ReactNode,
  // Its cards haven't come yet: skeleton cards stand in.
  loading?: boolean,
  // What stands in for one item while loading, where the shape's own skeleton card isn't it (a column of rows).
  skeleton?: ReactNode,
  // How many stand in, when the caller knows better than a rail's worth.
  skeletons?: number,
  // Its cards couldn't be loaded: a Retry button and why, in place of the cards.
  retry?: { message: string, onRetry: () => void },
  // Beside the heading, at the end: a "See all" link, a count.
  aside?: ReactNode,
  // Which shelf this is, for tests: `continue-watching`, `recent-movies`, `episodes`.
  shelfId?: string,
  // Shown in the heading's place, such as a show's season tabs; the title then names the rail for assistive technology only.
  header?: ReactNode,
  // When this changes the rail goes back to its start: its cards are in a new order, with the newest first.
  resetKey?: string,
}

/*
  The column widths, as a share of the rail, for the cards visible at once: a part of the next card
  always shows, so the rail reads as one that scrolls.
*/
const shapeColumns: Record<ShelfShape, string> = {
  portrait: [
    'auto-cols-[calc((100%-3*var(--cb-space-xs))/3.3)]',
    'sm:auto-cols-[calc((100%-4*var(--cb-space-xs))/4.4)]',
    'md:auto-cols-[calc((100%-5*var(--cb-space-s))/5.4)]',
    'lg:auto-cols-[calc((100%-6*var(--cb-space-s))/6.4)]',
    'xl:auto-cols-[calc((100%-8*var(--cb-space-s))/8.4)]',
    '2xl:auto-cols-[calc((100%-9*var(--cb-space-s))/9.4)]',
  ].join(' '),
  square: [
    'auto-cols-[calc((100%-2*var(--cb-space-xs))/2.1)]',
    'sm:auto-cols-[calc((100%-3*var(--cb-space-xs))/3.3)]',
    'md:auto-cols-[calc((100%-4*var(--cb-space-s))/4.4)]',
    'lg:auto-cols-[calc((100%-5*var(--cb-space-s))/5.4)]',
    'xl:auto-cols-[calc((100%-6*var(--cb-space-s))/6.4)]',
    '2xl:auto-cols-[calc((100%-7*var(--cb-space-s))/7.4)]',
  ].join(' '),
  landscape: [
    'auto-cols-[calc((100%-var(--cb-space-xs))/1.6)]',
    'sm:auto-cols-[calc((100%-2*var(--cb-space-xs))/2.5)]',
    'md:auto-cols-[calc((100%-3*var(--cb-space-s))/3.4)]',
    'lg:auto-cols-[calc((100%-4*var(--cb-space-s))/4.4)]',
    'xl:auto-cols-[calc((100%-5*var(--cb-space-s))/5.4)]',
    '2xl:auto-cols-[calc((100%-6*var(--cb-space-s))/6.4)]',
  ].join(' '),
}

const SKELETONS = 7

// A hand over the rail and its cards, not over the buttons on a card; while dragging, the snap and text selection are off.
const grab = [
  'pointer-fine:cursor-grab [&_[data-slot=poster-card]>:first-child]:cursor-[inherit]',
  'data-dragging:cursor-grabbing data-dragging:select-none data-dragging:[&_*]:cursor-grabbing data-flinging:snap-none',
].join(' ')

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/*
  A horizontal rail of cards under a heading. It scrolls by touch, trackpad and wheel, snaps to a
  card, and moves focus card to card with the arrow keys. Where there's a fine pointer it has arrows
  that page it along, and a mouse can drag it. A rail that failed shows a Retry button and why instead.
*/
export const Shelf = ({
  title, shape, columns, focus = 'first', children, loading, skeleton, skeletons = SKELETONS, retry, aside, shelfId, header, resetKey,
}: ShelfProps) => {
  const t = useStrings(strings)
  const headingId = useId()
  const rail = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })
  const drag = useRailDrag(rail)

  const measure = useCallback(() => {
    const el = rail.current
    if (!el) {
      return
    }
    const start = el.scrollLeft <= 1
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
    setEnds((was) => (was.start === start && was.end === end ? was : { start, end }))
  }, [])

  useEffect(() => {
    const el = rail.current
    if (!el) {
      return undefined
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    observer?.observe(el)

    return () => observer?.disconnect()
  }, [measure, children, loading])

  useEffect(() => {
    rail.current?.scrollTo({ left: 0, behavior: 'instant' })
  }, [resetKey])

  const page = (direction: 1 | -1) => {
    const el = rail.current
    if (!el) {
      return
    }
    const padding = parseFloat(getComputedStyle(el).paddingLeft) || 0
    el.scrollBy({ left: direction * (el.clientWidth - 2 * padding), behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  // Left and Right move focus along the rail, like the TV's remote; the browser scrolls it into view.
  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return
    }
    const items = [...(rail.current?.children ?? [])] as HTMLElement[]
    const at = items.findIndex((item) => item.contains(document.activeElement))
    if (at < 0) {
      return
    }
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1
    const controls = (item?: HTMLElement) => [...(item?.querySelectorAll<HTMLElement>('a, button, [tabindex]') ?? [])]
    const index = focus === 'same' ? Math.max(0, controls(items[at]).findIndex((el) => el === document.activeElement)) : 0
    const targets = controls(items[at + step])
    const next = targets[Math.min(index, targets.length - 1)]
    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  /*
    The browser scrolls a focused card only partly into view, and the snap can pull it back out, so a
    card that isn't wholly in view comes to the rail's start.
  */
  const onFocus = (event: FocusEvent<HTMLUListElement>) => {
    const el = rail.current
    const item = (event.target as HTMLElement).closest('li')
    if (!el || item?.parentElement !== el) {
      return
    }
    const padding = parseFloat(getComputedStyle(el).paddingLeft) || 0
    const bounds = el.getBoundingClientRect()
    const box = item.getBoundingClientRect()
    if (box.left >= bounds.left + padding - 1 && box.right <= bounds.right - padding + 1) {
      return
    }
    item.scrollIntoView({ block: 'nearest', inline: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  const arrows = !retry && !(ends.start && ends.end) && (
    <span className="hidden items-center gap-2xs pointer-fine:flex">
      <Button intent="ghost" size="sm" aria-label={t('shelf.previous')} disabled={ends.start} onClick={() => page(-1)} data-testid="shelf-prev">
        <Icon icon={CaretLeftIcon} className="rtl:-scale-x-100" />
      </Button>
      <Button intent="ghost" size="sm" aria-label={t('shelf.next')} disabled={ends.end} onClick={() => page(1)} data-testid="shelf-next">
        <Icon icon={CaretRightIcon} className="rtl:-scale-x-100" />
      </Button>
    </span>
  )

  return (
    <section data-slot="shelf" data-testid="shelf" data-shelf={shelfId} aria-labelledby={headingId} className="flex min-w-0 flex-col gap-xs">
      <div className={`flex min-w-0 items-center justify-between gap-s ${enter}`}>
        {header}
        <h2 id={headingId} data-testid="shelf-title" className={`m-0 min-w-0 truncate font-text text-(length:--cb-type-title-font-size) leading-[1.25] font-semibold text-text ${header ? 'sr-only' : ''}`}>{title}</h2>
        <span className="flex shrink-0 items-center gap-xs">
          {aside}
          {arrows}
        </span>
      </div>
      {retry
        ? (
          <div className={`flex min-w-0 flex-wrap items-center gap-s ${enter}`} data-slot="shelf-retry">
            <Button intent="primary" size="md" onClick={retry.onRetry} data-testid="shelf-retry">{t('shelf.retry')}</Button>
            <p className="m-0 min-w-0 type-body text-text-soft">{retry.message}</p>
          </div>
        )
        : (
          <ul
            ref={rail}
            onScroll={measure}
            onKeyDown={onKeyDown}
            onFocus={onFocus}
            {...drag}
            aria-labelledby={headingId}
            aria-busy={loading || undefined}
            className={`m-0 grid list-none grid-flow-col gap-xs overflow-x-auto overscroll-x-contain py-s -my-s snap-x snap-mandatory [scrollbar-width:none] md:gap-s [&::-webkit-scrollbar]:hidden ${grab} ${staggerCols} ${columns ?? shapeColumns[shape]} ${bleed}`}
          >
            {loading
              ? Array.from({ length: skeletons }, (_, i) => (
                <li key={i} className={`snap-start ${enter}`}>
                  {skeleton ?? (shape === 'square' ? <Skeleton className="block aspect-media-square w-full" /> : <PosterCardSkeleton shape={shape} />)}
                </li>
              ))
              : Children.map(children, (child) => child && <li className={`min-w-0 snap-start ${enter}`}>{child}</li>)}
          </ul>
        )}
    </section>
  )
}
