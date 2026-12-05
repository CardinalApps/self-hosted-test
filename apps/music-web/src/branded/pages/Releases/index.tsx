import { useId } from 'react'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { ReleaseCard } from '@cardinalapps/ui/media/music'
import { PosterGrid } from '@cardinalapps/ui/media/PosterGrid'
import { VirtualGrid } from '@cardinalapps/ui/media/VirtualGrid'
import { VinylRecordIcon } from '@cardinalapps/ui/shell/Glyphs'
import { Page } from '@cardinalapps/ui/shell/Page'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import type { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import { useReleasesInfiniteQuery } from '../../../pages/Releases/useReleasesInfiniteQuery'
import { ListToolbar } from '../../lists/ListToolbar'
import { ErrorState } from '../shared/ErrorState'
import { MUSIC_LISTS, useMusicInfiniteList, useReportTotal } from '../../hooks/useMusicInfiniteList'
import strings from './i18n'

const { virtualViewName: VIEW_NAME, toolbarName: TOOLBAR_NAME } = MUSIC_LISTS.releases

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

/*
  The grid itself, over the legacy page's query, which starts on the page that holds the saved
  view's first card, read as it mounts.
*/
const ReleasesGrid = ({ labelledBy, onTotal }: { labelledBy: string, onTotal: (total: number) => void }) => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const loadError = useLoadError()
  const query = useReleasesInfiniteQuery(VIEW_NAME, TOOLBAR_NAME)
  const total = query.data?.pages?.[0]?.[1] ?? 0
  useReportTotal(onTotal, query)

  if (query.isError && !query.data) {
    return <ErrorState level={2} error={loadError(query.error, t('releases.what'))} onRetry={() => { void query.refetch() }} />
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
  const headingId = useId()
  const list = useMusicInfiniteList('releases')

  return (
    <Page
      title={<span id={headingId}>{t('releases.title')}</span>}
      data-testid="releases-page"
      actions={(
        <ListToolbar
          toolbar={list.toolbar}
          defaults={list.defaults}
          count={list.total ? t(list.total === 1 ? 'releases.count.one' : 'releases.count.other', { num: formatWithCommas(list.total) }) : undefined}
          orderBy={MUSIC_LISTS.releases.orderBy.map((id) => ({ id, label: t.dynamic(`releases.order-by.${id}`, id) }))}
          data-testid="releases-toolbar"
        />
      )}
    >
      {list.ready
        ? <ReleasesGrid key={list.listKey} labelledBy={headingId} onTotal={list.onTotal} />
        : <PosterGrid shape="square" loading placeholder={<CardSkeleton />} aria-labelledby={headingId} />}
    </Page>
  )
}

export default Releases
