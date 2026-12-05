import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FilmSlateIcon, MagnifyingGlassIcon, TelevisionIcon } from '@cardinalapps/branding/icon'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { PosterCard } from '@cardinalapps/ui/media/PosterCard'
import { PosterGrid } from '@cardinalapps/ui/media/PosterGrid'
import { VirtualGrid } from '@cardinalapps/ui/media/VirtualGrid'
import type { PosterShape } from '@cardinalapps/ui/media/PosterCard'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { Entrance, enter } from '@cardinalapps/ui/shell/Motion'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { pageParamForView } from '@cardinalapps/ui/src/hooks/useVirtualRows'
import { layoutActions, layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { useGetCinemaCountsQuery, useGetCinemaGenresQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'

import { usePlay } from '../../player'
import { useTabReselect } from '../../shell/navigation'
import { movieCard, showCard, unsortedCard } from './cards'
import type { Card } from './cards'
import { DEFAULT_FILTERS, filtersFrom, isDefault, PAGE_SIZE, paramsFrom } from './config'
import type { Filters, LibraryKind } from './config'
import strings from './i18n'
import { useLibraryList } from './useLibraryList'
import type { Row } from './useLibraryList'
import { useScrolledPast } from './useScrolledPast'
import { Toolbar } from './Toolbar'

const withCommas = (n: number) => n.toLocaleString('en-US')

// Where a library's grid is kept, per set of filters, for Back to return to.
const viewName = (kind: LibraryKind, filters: Filters) => `cinema-library:${kind}?${new URLSearchParams(paramsFrom(filters)).toString()}`

/*
  Movies or TV: the toolbar, "Showing a–b of N", and the library's cards in a grid that loads as it
  scrolls, holding only the rows near the screen. The filters live in the address, and the grid's
  place in the layout store, so Back returns to the same place in the same grid; the tab chosen
  again starts it over.
*/
export const Library = ({ kind, title }: { kind: LibraryKind, title: string }) => {
  const t = useStrings(strings)
  const loadError = useLoadError()
  const headingId = useId()
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => filtersFrom(kind, params), [kind, params])
  const dispatch = useAppDispatch()
  const name = viewName(kind, filters)
  const { [name]: view } = useAppSelector(layoutSelectors.virtualViews)
  // The page the query starts on, read once per grid: the view moves on as soon as the grid scrolls.
  const [start, setStart] = useState({ name, param: pageParamForView(view, PAGE_SIZE) })
  if (start.name !== name) {
    setStart({ name, param: pageParamForView(view, PAGE_SIZE) })
  }
  const list = useLibraryList(kind, filters, start.param)
  const play = usePlay()
  const { data: genreRows } = useGetCinemaGenresQuery({ take: 200, orderBy: 'name', order: 'ASC' })
  const { data: counts } = useGetCinemaCountsQuery(undefined, { skip: kind !== 'movies' })
  const genres = useMemo(() => (genreRows?.[0] ?? []).map((genre) => ({ id: genre.cinemaGenreId, name: genre.name })), [genreRows])
  const toolbar = useRef<HTMLDivElement>(null)
  const [generation, setGeneration] = useState(0)

  const unsorted = filters.view === 'unsorted'
  const shape: PosterShape = unsorted ? 'landscape' : 'portrait'
  const ready = list.status === 'ready' && list.total > 0
  const scrolled = useScrolledPast(toolbar, ready)
  const range = view?.total === list.total && view.end > 0 ? { from: view.start, to: view.end } : { from: 1, to: Math.min(list.total, PAGE_SIZE) }

  const change = (next: Filters) => {
    dispatch(layoutActions.removeVirtualView(viewName(kind, next)))
    setParams(paramsFrom(next))
    window.scrollTo({ top: 0 })
  }

  useTabReselect(kind, () => {
    dispatch(layoutActions.removeVirtualView(name))
    dispatch(layoutActions.removeVirtualView(viewName(kind, DEFAULT_FILTERS)))
    setParams({})
    setGeneration((n) => n + 1)
  })

  // Once the filters are back to the default, so it's the default grid that starts over.
  useEffect(() => {
    if (generation) list.restart()
  }, [generation])

  const cardOf = (row: Row): Card & { key: string } => {
    if (row.kind === 'movie') {
      const card = movieCard(row.movie)
      return { ...card, key: card.cardKey, onPlay: () => { void play.movieById(row.movie.movieId) } }
    }
    if (row.kind === 'show') {
      const card = showCard(row.show, (count) => (count === 1 ? t('library.show.episode') : t('library.show.episodes', { count: withCommas(count) })))
      return { ...card, key: card.cardKey }
    }
    const card = unsortedCard(row.video, t('library.unsorted.untitled'))
    const playIt = () => { void play.unsorted(row.video) }
    return { ...card, key: card.cardKey, onClick: playIt, onPlay: playIt }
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

    return (
      <VirtualGrid
        key={`${name}#${generation}`}
        virtualViewName={name}
        shape={shape}
        data={list.data}
        paging={list.paging}
        aria-labelledby={headingId}
        data-testid="library-grid"
        renderItem={(row) => {
          const { key, ...card } = cardOf(row)
          return <PosterCard key={key} {...card} />
        }}
      />
    )
  }

  return (
    <Entrance ready={list.status !== 'loading'} resetKey={name}>
      <div data-testid="library-page" data-library={kind} className={`flex flex-col gap-xs md:gap-s ${gutter}`}>
        <h1 id={headingId} className="sr-only">{title}</h1>
        <div ref={toolbar} className={`flex flex-col gap-xs md:gap-s ${enter}`}>
          <Toolbar kind={kind} filters={filters} genres={genres} unsortedCount={counts?.unsorted ?? -1} onChange={change} />
          <p
            data-testid="library-status"
            data-total={ready ? list.total : undefined}
            data-from={ready ? range.from : undefined}
            data-to={ready ? range.to : undefined}
            aria-live="polite"
            className={`m-0 min-h-[1.5em] type-body font-medium tracking-[0.02em] text-text-soft ${ready ? '' : 'invisible'}`}
          >
            {ready ? statusText : ''}
          </p>
        </div>
        {body()}
        {ready && scrolled && (
          <p
            aria-hidden="true"
            data-testid="library-status-pill"
            className="fixed top-[4rem] left-1/2 z-10 m-0 -translate-x-1/2 rounded-[calc(infinity*1px)] border-solid border-(length:--cb-rule-row) border-rule bg-ground-low/94 px-s py-2xs type-body-s font-medium whitespace-nowrap text-text-body shadow-raised-s transition-opacity duration-fast ease-standard starting:opacity-0 md:top-[4.875rem]"
          >
            {statusText}
          </p>
        )}
      </div>
    </Entrance>
  )
}
