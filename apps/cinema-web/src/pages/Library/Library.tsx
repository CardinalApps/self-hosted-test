import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { FilmSlateIcon, MagnifyingGlassIcon, TelevisionIcon } from '@cardinalapps/branding/icon'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { PosterCard } from '@cardinalapps/ui/media/PosterCard'
import { PosterGrid } from '@cardinalapps/ui/media/PosterGrid'
import { VirtualGrid } from '@cardinalapps/ui/media/VirtualGrid'
import type { PosterShape } from '@cardinalapps/ui/media/PosterCard'
import { useLibraryScope } from '@cardinalapps/ui/shell/AppShell'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { Entrance, enter } from '@cardinalapps/ui/shell/Motion'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { pageParamForView } from '@cardinalapps/ui/src/hooks/useVirtualRows'
import { layoutActions, layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { useGetCinemaCountsQuery, useGetCinemaGenresQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'

import { usePlay } from '../../player'
import { useTabReselect } from '../../shell/navigation'
import { movieCard, showCard, unsortedCard } from './cards'
import type { Card } from './cards'
import { DEFAULT_FILTERS, filtersFrom, isDefault, PAGE_SIZE, paramsFrom } from './config'
import type { Filters, LibraryKind } from './config'
import strings from './i18n'
import { hasFilters, memoryName, memoryOf, sameMemory, startFrom, startsFromMemory } from './memory'
import type { Memory } from './memory'
import { useLibraryList } from './useLibraryList'
import type { Row } from './useLibraryList'
import { useScrolledPast } from './useScrolledPast'
import { Toolbar } from './Toolbar'

const withCommas = (n: number) => n.toLocaleString('en-US')

// Where a library's grid is kept, per set of filters and libraries, for Back to return to.
const viewName = (kind: LibraryKind, filters: Filters, libraries = '') => `cinema-library:${kind}?${new URLSearchParams({ ...paramsFrom(filters), ...(libraries && { libraries }) }).toString()}`

/*
  Movies or TV: the toolbar, "Showing a–b of N", and the library's cards in a grid that loads as it
  scrolls, holding only the rows near the screen. The filters live in the address, and the grid's
  place in the layout store, so Back returns to the same place in the same grid; the tab chosen
  again starts it over. The page remembers its filters (`./memory`): opened by the nav or a link
  with none in its address, it starts from them.
*/
export const Library = ({ kind, title }: { kind: LibraryKind, title: string }) => {
  const t = useStrings(strings)
  const loadError = useLoadError()
  const headingId = useId()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigationType = useNavigationType()
  const dispatch = useAppDispatch()

  const instance = useGetInstanceQuery()
  const userId = useSelector(mediaServerUserSelectors.current)?.userId
  // Undefined until the server is known; null when it can't be, and nothing is remembered.
  const memoryKey = instance.data?.instanceId && userId ? memoryName(kind, instance.data.instanceId, userId) : instance.isError ? null : undefined
  const { [memoryKey ?? '']: stored } = useAppSelector(layoutSelectors.toolbarValues)
  const { data: genreRows, isError: genresFailed } = useGetCinemaGenresQuery({ take: 200, orderBy: 'name', order: 'ASC' })
  const { data: counts, isError: countsFailed } = useGetCinemaCountsQuery(undefined, { skip: kind !== 'movies' })
  const genres = useMemo(() => (genreRows?.[0] ?? []).map((genre) => ({ id: genre.cinemaGenreId, name: genre.name })), [genreRows])

  // Each visit, not each mount: the page stays mounted when the nav leaves it and comes straight back.
  const popped = navigationType === 'POP' && location.key !== 'default'
  const [arriving, setArriving] = useState(() => startsFromMemory(params, popped))
  const [visit, setVisit] = useState(location.key)
  if (visit !== location.key) {
    setVisit(location.key)
    if (startsFromMemory(params, popped)) setArriving(true)
  }
  const known = {
    genres: genreRows ? genres.map((genre) => genre.id) : genresFailed ? null : undefined,
    unsorted: kind !== 'movies' ? null : counts ? counts.unsorted : countsFailed ? null : undefined,
  }
  // What this visit starts from while it arrives: undefined while that is being worked out, which holds the grid.
  const remembered = !arriving ? null : memoryKey === null ? {} : memoryKey === undefined ? undefined : startFrom(kind, stored, known)
  const q = params.get('q')
  const shown = (remembered ? new URLSearchParams({ ...remembered, ...(q && { q }) }) : params).toString()
  const filters = useMemo(() => filtersFrom(kind, new URLSearchParams(shown)), [kind, shown])

  const remember = (memory: Memory) => {
    if (!memoryKey || sameMemory(stored, memory)) return
    dispatch(Object.keys(memory).length
      ? layoutActions.setToolbarValues({ name: memoryKey, values: memory })
      : layoutActions.removeToolbarValues(memoryKey))
  }

  // The address is written to say what the page shows, in place of the bare one it arrived at, and the page arrives once it does.
  const arrived = !!remembered
  useLayoutEffect(() => {
    if (!remembered) return
    remember(remembered)
    if (Object.keys(remembered).length) {
      setParams(new URLSearchParams(shown), { replace: true })
    } else {
      setArriving(false)
    }
  }, [arrived])
  if (remembered && hasFilters(params)) {
    setArriving(false)
  }

  // Filters in the address, opened or chosen, are the ones remembered.
  const paramsKey = params.toString()
  useEffect(() => {
    if (!arriving && hasFilters(params)) remember(memoryOf(filtersFrom(kind, params)))
  }, [paramsKey, arriving, memoryKey])

  const scope = useLibraryScope()
  const name = viewName(kind, filters, scope.key)
  const { [name]: view } = useAppSelector(layoutSelectors.virtualViews)
  /*
    Libraries chosen in the header while the grid is on screen start it at the top, as new filters
    do. The grid waits a render for the place saved under the new choice to be let go of.
  */
  const [settledScope, setSettledScope] = useState(scope.pending ? null : scope.key)
  const rescoping = !scope.pending && settledScope !== null && settledScope !== scope.key
  // The page the query starts on, read once per grid: the view moves on as soon as the grid scrolls.
  const [start, setStart] = useState({ name, param: pageParamForView(view, PAGE_SIZE) })
  if (start.name !== name) {
    setStart({ name, param: pageParamForView(rescoping ? undefined : view, PAGE_SIZE) })
  }
  const list = useLibraryList(kind, filters, start.param, { ...scope, pending: scope.pending || remembered === undefined })

  useLayoutEffect(() => {
    if (rescoping) {
      dispatch(layoutActions.removeVirtualView(name))
      window.scrollTo({ top: 0 })
    }
    if (!scope.pending) {
      setSettledScope(scope.key)
    }
  }, [scope.pending, scope.key])
  const play = usePlay()
  const toolbar = useRef<HTMLDivElement>(null)
  const [generation, setGeneration] = useState(0)

  const unsorted = filters.view === 'unsorted'
  const shape: PosterShape = unsorted ? 'landscape' : 'portrait'
  const ready = list.status === 'ready' && list.total > 0
  const scrolled = useScrolledPast(toolbar, ready)
  const range = view?.total === list.total && view.end > 0 ? { from: view.start, to: view.end } : { from: 1, to: Math.min(list.total, PAGE_SIZE) }

  const change = (next: Filters) => {
    remember(memoryOf(next))
    dispatch(layoutActions.removeVirtualView(viewName(kind, next, scope.key)))
    setParams(paramsFrom(next))
    window.scrollTo({ top: 0 })
  }

  useTabReselect(kind, () => {
    remember({})
    dispatch(layoutActions.removeVirtualView(name))
    dispatch(layoutActions.removeVirtualView(viewName(kind, DEFAULT_FILTERS, scope.key)))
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
    if (list.status === 'loading' || rescoping) {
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
          : [scope.libraries.length ? `scoped-${kind}` : kind, kind === 'movies' ? FilmSlateIcon : TelevisionIcon] as const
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
            className="fixed top-xs left-1/2 z-10 m-0 -translate-x-1/2 rounded-[calc(infinity*1px)] border-solid border-(length:--cb-rule-row) border-rule bg-ground-low/94 px-s py-2xs type-body-s font-medium whitespace-nowrap text-text-body shadow-raised-s transition-opacity duration-fast ease-standard starting:opacity-0 md:top-[4.25rem]"
          >
            {statusText}
          </p>
        )}
      </div>
    </Entrance>
  )
}
