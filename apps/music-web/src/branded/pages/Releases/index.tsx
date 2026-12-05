import { useEffect, useId, useState } from 'react'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { ReleaseCard } from '@cardinalapps/ui/media/music'
import { PosterGrid } from '@cardinalapps/ui/media/PosterGrid'
import { VirtualGrid } from '@cardinalapps/ui/media/VirtualGrid'
import { VinylRecordIcon } from '@cardinalapps/ui/shell/Glyphs'
import { Page } from '@cardinalapps/ui/shell/Page'
import { useToolbarState } from '@cardinalapps/ui/src/components/interaction/Toolbar/useToolbarState'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import { layoutActions, layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import type { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import { useReleasesInfiniteQuery } from '../../../pages/Releases/useReleasesInfiniteQuery'
import { ListToolbar } from '../../lists/ListToolbar'
import strings from './i18n'

// The legacy page's toolbar and view names, so a saved sort and place carry across builds.
const TOOLBAR_NAME = 'music-releases-toolbar'
const VIEW_NAME = 'releases-page'

// The legacy toolbar's starting values: its order item's default and its order-by item's `initialValue`.
const DEFAULTS = { order: 'ASC', orderBy: 'title' }
const ORDER_BY = ['title', 'createdAt']

/*
  A card's place while its page loads, as tall as a card: the list endpoint sends no artist, so a
  card is a cover and one line of title. The grid sizes its rows from this, and restores a saved
  place by that size.
*/
const CardSkeleton = () => (
  <span data-slot="release-card-skeleton" aria-hidden="true" className="flex min-w-0 flex-col">
    <Skeleton className="block aspect-media-square w-full" />
    <span className="mt-2xs block type-body"><Skeleton className="inline-block h-[1em] w-3/4 align-middle" /></span>
  </span>
)

// "1–24 of 2,885", from the saved view the grid keeps up to date, as the legacy toolbar counted.
const Count = () => {
  const t = useStrings(strings)
  const view = useAppSelector((state) => layoutSelectors.virtualViews(state)?.[VIEW_NAME])

  if (!view?.start || !view?.end || !view?.total) {
    return null
  }

  return <>{t('releases.count', { from: formatWithCommas(view.start), to: formatWithCommas(view.end), total: formatWithCommas(view.total) })}</>
}

/*
  The grid itself, over the legacy page's query, which starts on the page that holds the saved
  view's first card, read as it mounts.
*/
const ReleasesGrid = ({ labelledBy }: { labelledBy: string }) => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const loadError = useLoadError()
  const query = useReleasesInfiniteQuery(VIEW_NAME, TOOLBAR_NAME)
  const total = query.data?.pages?.[0]?.[1] ?? 0

  if (query.isError && !query.data) {
    const error = loadError(query.error, t('releases.what'))
    return <StateView kind="error" level={2} {...error} onRetry={error.retry ? () => { void query.refetch() } : undefined} />
  }

  if (query.isSuccess && total === 0) {
    return <StateView kind="empty" icon={VinylRecordIcon} title={t('releases.empty.title')} message={t('releases.empty.message')} />
  }

  if (query.isLoading) {
    return <PosterGrid shape="square" loading placeholder={<CardSkeleton />} aria-labelledby={labelledBy} data-testid="releases-loading" />
  }

  return (
    <VirtualGrid<MusicReleaseType>
      virtualViewName={VIEW_NAME}
      shape="square"
      data={query.data}
      paging={query}
      placeholder={<CardSkeleton />}
      aria-labelledby={labelledBy}
      data-testid="releases-grid"
      renderItem={(release) => (
        <ReleaseCard
          releaseId={release.musicReleaseId as string}
          coverId={release.id}
          hasArtwork={!!release.thumbnails?.length}
          title={release.title}
          to={appUrl('release', { params: { ':id': String(release.musicReleaseId ?? '') } })}
          artistName={release.artist?.name}
          artistTo={release.artist?.musicArtistId ? appUrl('artist', { params: { ':id': release.artist.musicArtistId } }) : undefined}
          tracks={(release.tracks as MusicTrackType[]) ?? []}
        />
      )}
    />
  )
}

/*
  Every release in the chosen libraries as a cover with its title beneath, A to Z by default, in a
  grid that loads as it scrolls and keeps only the rows near the screen. Sort and place are kept
  where the legacy page keeps them, so Back returns to the same place.
*/
const Releases = () => {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const headingId = useId()
  const toolbar = useToolbarState({ name: TOOLBAR_NAME, defaults: DEFAULTS, virtualViewName: VIEW_NAME })
  const libraries = useAppSelector(librarySelectors.current)
  const values = { ...DEFAULTS, ...toolbar.values }
  const listKey = `${values.orderBy}:${values.order}|${(libraries ?? []).join(',')}`

  /*
    A new sort or library choice is a new list, which starts at its top. The old grid goes at once
    (it would otherwise page the old list back to its top), and the new one mounts only once the
    old place is forgotten, so it has none to restore.
  */
  const [gridKey, setGridKey] = useState(listKey)
  useEffect(() => {
    if (gridKey !== listKey) {
      dispatch(layoutActions.removeVirtualView(VIEW_NAME))
      window.scrollTo({ top: 0 })
      setGridKey(listKey)
    }
  }, [listKey])

  return (
    <Page
      title={<span id={headingId}>{t('releases.title')}</span>}
      data-testid="releases-page"
      actions={(
        <ListToolbar
          toolbar={toolbar}
          defaults={DEFAULTS}
          count={<Count />}
          orderBy={ORDER_BY.map((id) => ({ id, label: t.dynamic(`releases.order-by.${id}`, id) }))}
          data-testid="releases-toolbar"
        />
      )}
    >
      {gridKey === listKey
        ? <ReleasesGrid key={gridKey} labelledBy={headingId} />
        : <PosterGrid shape="square" loading placeholder={<CardSkeleton />} aria-labelledby={headingId} />}
    </Page>
  )
}

export default Releases
