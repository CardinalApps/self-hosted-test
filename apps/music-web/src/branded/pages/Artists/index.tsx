import { useId } from 'react'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { ArtistTile, ArtistTileSkeleton } from '@cardinalapps/ui/media/music'
import { PosterGrid } from '@cardinalapps/ui/media/PosterGrid'
import { VirtualGrid } from '@cardinalapps/ui/media/VirtualGrid'
import { MicrophoneStageIcon } from '@cardinalapps/ui/shell/Glyphs'
import { Page } from '@cardinalapps/ui/shell/Page'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import type { MusicArtistType } from '@cardinalapps/ui/src/store/apis/musicArtists'

import { useArtistsInfiniteQuery } from '../../../pages/Artists/useArtistsInfiniteQuery'
import { ListToolbar } from '../../lists/ListToolbar'
import { ErrorState } from '../shared/ErrorState'
import { MUSIC_LISTS, useMusicInfiniteList, useReportTotal } from '../../hooks/useMusicInfiniteList'
import strings from './i18n'

const { virtualViewName, toolbarName } = MUSIC_LISTS.artists

const Loading = ({ labelledBy }: { labelledBy: string }) => (
  <PosterGrid shape="landscape" loading placeholder={<ArtistTileSkeleton />} aria-labelledby={labelledBy} data-testid="artists-loading" />
)

const ArtistsList = ({ labelledBy, onTotal }: { labelledBy: string, onTotal: (total: number) => void }) => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const loadError = useLoadError()
  const query = useArtistsInfiniteQuery(virtualViewName, toolbarName)
  const total = query.data?.pages?.[0]?.[1] ?? 0
  useReportTotal(onTotal, query)

  if (query.isError && !query.data) {
    return <ErrorState level={2} error={loadError(query.error, t('artists.what'))} onRetry={() => { void query.refetch() }} />
  }

  if (query.isSuccess && total === 0) {
    return <StateView kind="empty" icon={MicrophoneStageIcon} title={t('artists.empty.title')} message={t('artists.empty.message')} />
  }

  if (query.isLoading) {
    return <Loading labelledBy={labelledBy} />
  }

  return (
    <VirtualGrid<MusicArtistType>
      virtualViewName={virtualViewName}
      shape="landscape"
      data={query.data}
      paging={query}
      aria-labelledby={labelledBy}
      data-testid="artists-list"
      placeholder={<ArtistTileSkeleton />}
      renderItem={(artist) => (
        <ArtistTile
          artistId={artist.musicArtistId}
          name={artist.name}
          to={appUrl('artist', { params: { ':id': artist.musicArtistId ?? '' } })}
          numReleases={artist.releases?.length || 0}
          numTracks={artist.tracks?.length || 0}
        />
      )}
    />
  )
}

/*
  Every artist in the chosen libraries, A to Z by default, in columns that load as they scroll and
  keep only the rows near the screen.
*/
const Artists = () => {
  const t = useStrings(strings)
  const titleId = useId()
  const list = useMusicInfiniteList('artists')

  return (
    <Page
      title={<span id={titleId}>{t('artists.title')}</span>}
      data-testid="artists-page"
      actions={(
        <ListToolbar
          toolbar={list.toolbar}
          defaults={list.defaults}
          count={list.total ? t(list.total === 1 ? 'artists.count.one' : 'artists.count.other', { num: formatWithCommas(list.total) }) : undefined}
          orderBy={MUSIC_LISTS.artists.orderBy.map((id) => ({ id, label: t.dynamic(`artists.order-by.${id}`, id) }))}
          data-testid="artists-toolbar"
        />
      )}
    >
      {list.ready
        ? <ArtistsList key={list.listKey} labelledBy={titleId} onTotal={list.onTotal} />
        : <Loading labelledBy={titleId} />}
    </Page>
  )
}

export default Artists
