import { useEffect, useId, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FilmSlateIcon, MagnifyingGlassIcon, TelevisionIcon } from '@cardinalapps/branding/icon'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { PosterCard } from '@cardinalapps/ui/media/PosterCard'
import { PosterGrid } from '@cardinalapps/ui/media/PosterGrid'
import type { PosterShape } from '@cardinalapps/ui/media/PosterCard'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useGetCinemaCountsQuery, useGetCinemaGenresQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'

import { useTabReselect } from '../../shell/navigation'
import { movieCard, showCard, unsortedCard } from './cards'
import type { Card } from './cards'
import { filtersFrom, isDefault, paramsFrom } from './config'
import type { Filters, LibraryKind } from './config'
import strings from './i18n'
import { usePlayMovie, usePlayUnsorted } from './play'
import { useLibraryList } from './useLibraryList'
import type { Row } from './useLibraryList'
import { useVisibleRange } from './useVisibleRange'
import { Toolbar } from './Toolbar'

const withCommas = (n: number) => n.toLocaleString('en-US')

const aspect: Record<PosterShape, string> = {
  portrait: 'aspect-media-poster',
  landscape: 'aspect-media-wide',
}

// Calls `onVisible` while it is near the screen: the edge of what's loaded, where the next page goes.
const useNearScreen = (onVisible?: () => void) => {
  const ref = useRef<HTMLSpanElement>(null)
  const latest = useRef(onVisible)
  latest.current = onVisible

  useEffect(() => {
    const el = ref.current
    if (!el || !onVisible || typeof IntersectionObserver === 'undefined') {
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) latest.current?.()
    }, { rootMargin: '800px 0px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [Boolean(onVisible)])

  return ref
}

// An unloaded tile: the TV's plain glass, holding the grid's place until its page comes.
const Placeholder = ({ shape, onVisible }: { shape: PosterShape, onVisible?: () => void }) => {
  const ref = useNearScreen(onVisible)
  return <span ref={ref} aria-hidden="true" data-slot="library-placeholder" className={`block rounded-card bg-glass ${aspect[shape]}`} />
}

/*
  Movies or TV: the toolbar, "Showing a–b of N", and the library's cards in a grid that loads as it
  scrolls. The filters live in the address, so Back returns to the same grid; the tab chosen again
  starts it over.
*/
export const Library = ({ kind, title }: { kind: LibraryKind, title: string }) => {
  const t = useStrings(strings)
  const loadError = useLoadError()
  const headingId = useId()
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => filtersFrom(kind, params), [kind, params])
  const list = useLibraryList(kind, filters)
  const playMovie = usePlayMovie()
  const playUnsorted = usePlayUnsorted()
  const { data: genreRows } = useGetCinemaGenresQuery({ take: 200, orderBy: 'name', order: 'ASC' })
  const { data: counts } = useGetCinemaCountsQuery(undefined, { skip: kind !== 'movies' })
  const genres = useMemo(() => (genreRows?.[0] ?? []).map((genre) => ({ id: genre.cinemaGenreId, name: genre.name })), [genreRows])
  const toolbar = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)

  const unsorted = filters.view === 'unsorted'
  const shape: PosterShape = unsorted ? 'landscape' : 'portrait'
  const ready = list.status === 'ready' && list.total > 0
  const range = useVisibleRange(grid, toolbar, list.total, ready)

  const change = (next: Filters) => {
    setParams(paramsFrom(next))
    window.scrollTo({ top: 0 })
  }

  useTabReselect(kind, () => {
    setParams({})
    list.retry()
  })

  const cardOf = (row: Row): Card & { key: string } => {
    if (row.kind === 'movie') {
      const card = movieCard(row.movie)
      return { ...card, key: card.cardKey, onPlay: () => { void playMovie(row.movie.movieId) } }
    }
    if (row.kind === 'show') {
      const card = showCard(row.show, (count) => (count === 1 ? t('library.show.episode') : t('library.show.episodes', { count: withCommas(count) })))
      return { ...card, key: card.cardKey }
    }
    const card = unsortedCard(row.video, t('library.unsorted.untitled'))
    const play = () => { void playUnsorted(row.video) }
    return { ...card, key: card.cardKey, onClick: play, onPlay: play }
  }

  const statusText = t('library.status', { from: withCommas(range.from), to: withCommas(Math.max(range.from, range.to)), total: withCommas(list.total) })

  const body = () => {
    if (list.status === 'loading') {
      return <PosterGrid shape={shape} loading aria-labelledby={headingId} />
    }
    if (list.status === 'error') {
      const e = loadError(list.error, t(kind === 'movies' ? 'library.error.movies' : 'library.error.tv'))
      return <StateView kind="error" level={2} {...e} onRetry={e.retry ? list.retry : undefined} />
    }
    if (!list.total) {
      const [key, icon] = unsorted
        ? ['unsorted', FilmSlateIcon] as const
        : !isDefault(filters)
          ? ['matches', MagnifyingGlassIcon] as const
          : [kind, kind === 'movies' ? FilmSlateIcon : TelevisionIcon] as const
      return <StateView kind="empty" icon={icon} title={t.dynamic(`library.empty.${key}.title`, '')} message={t.dynamic(`library.empty.${key}.message`, '')} />
    }

    const end = list.offset + list.rows.length
    const trailing = list.hasNext ? Math.min(list.total - end, 40) : 0
    const tiles = [
      ...Array.from({ length: list.offset }, (_, i) => (
        <Placeholder key={`before-${i}`} shape={shape} onVisible={i === list.offset - 1 ? list.previous : undefined} />
      )),
      ...list.rows.map((row) => {
        const { key, ...card } = cardOf(row)
        return <PosterCard key={key} {...card} />
      }),
      ...Array.from({ length: trailing }, (_, i) => (
        <Placeholder key={`after-${end + i}`} shape={shape} onVisible={i === 0 ? list.next : undefined} />
      )),
    ]

    return (
      <div ref={grid}>
        <PosterGrid shape={shape} aria-labelledby={headingId} data-testid="library-grid">{tiles}</PosterGrid>
      </div>
    )
  }

  return (
    <div data-testid="library-page" data-library={kind} className={`flex flex-col gap-s md:gap-m ${gutter}`}>
      <h1 id={headingId} className="sr-only">{title}</h1>
      <div ref={toolbar} className="flex flex-col gap-xs md:gap-s">
        <Toolbar kind={kind} filters={filters} genres={genres} unsortedCount={counts?.unsorted ?? -1} onChange={change} />
        <p
          data-testid="library-status"
          data-total={ready ? list.total : undefined}
          aria-live="polite"
          className={`m-0 min-h-[1.5em] type-body font-medium tracking-[0.02em] text-text-soft ${ready ? '' : 'invisible'}`}
        >
          {ready ? statusText : ''}
        </p>
      </div>
      {body()}
      {ready && range.scrolled && (
        <p
          aria-hidden="true"
          data-testid="library-status-pill"
          className="fixed top-[4.75rem] left-1/2 z-10 m-0 -translate-x-1/2 rounded-[calc(infinity*1px)] border-solid border-(length:--cb-rule-row) border-rule bg-ground-low/94 px-s py-2xs type-body font-medium whitespace-nowrap text-text-body shadow-raised-s md:top-[6.75rem] 2xl:top-[8.5rem]"
        >
          {statusText}
        </p>
      )}
    </div>
  )
}
