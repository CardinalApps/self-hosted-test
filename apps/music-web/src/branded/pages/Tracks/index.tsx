import { useId } from 'react'
import { generatePath } from 'react-router-dom'
import { EmptyState } from '@cardinalapps/ui/feedback/EmptyState'
import { TrackRow, TrackRowSkeleton, VirtualList } from '@cardinalapps/ui/media/music'
import { MusicNoteIcon } from '@cardinalapps/ui/shell/Glyphs'
import { Page } from '@cardinalapps/ui/shell/Page'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import { useTracksInfiniteQuery } from '../../../pages/Tracks/useTracksInfiniteQuery'
import { ListToolbar } from '../../lists/ListToolbar'
import { MUSIC_LISTS, useMusicInfiniteList, useReportTotal } from '../../hooks/useMusicInfiniteList'
import strings from './i18n'

const LOADING_ROWS = 12

const Loading = () => (
  <div aria-hidden="true" data-testid="tracks-loading">
    {Array.from({ length: LOADING_ROWS }, (_, i) => <TrackRowSkeleton key={i} />)}
  </div>
)

const renderTrack = (track: MusicTrackType) => {
  const artist = track.artists?.[0] as { name?: string, musicArtistId?: string } | undefined

  return (
    <TrackRow
      trackId={track.musicTrackId}
      title={track.title?.trim()}
      artistName={artist?.name ?? ''}
      artistTo={artist?.musicArtistId ? generatePath(MusicRoutes.artist, { id: artist.musicArtistId }) : undefined}
      releaseTitle={track.release?.title ?? ''}
      releaseTo={track.release?.musicReleaseId ? generatePath(MusicRoutes.release, { id: track.release.musicReleaseId }) : undefined}
      coverId={track.release?.id}
      duration={typeof track.duration === 'number' ? track.duration : undefined}
      rating={track.rating}
    />
  )
}

const TracksList = ({ labelledBy, onTotal }: { labelledBy: string, onTotal: (total: number) => void }) => {
  const t = useStrings(strings)
  const query = useTracksInfiniteQuery(MUSIC_LISTS.tracks.virtualViewName, MUSIC_LISTS.tracks.toolbarName)
  useReportTotal(onTotal, query)

  if (query.isSuccess && !query.data?.pages?.[0]?.[1]) {
    return <EmptyState icon={MusicNoteIcon} title={t('tracks.empty.title')} data-testid="tracks-empty">{t('tracks.empty.message')}</EmptyState>
  }

  if (query.isLoading) {
    return <Loading />
  }

  return (
    <VirtualList
      virtualViewName={MUSIC_LISTS.tracks.virtualViewName}
      data={query.data}
      paging={query}
      placeholder={<TrackRowSkeleton />}
      renderItem={renderTrack}
      aria-labelledby={labelledBy}
      data-testid="tracks-list"
    />
  )
}

/*
  Every track in the chosen libraries, one line each, in the order the legacy Tracks toolbar keeps.
  Play plays the track alone, as the legacy row does.
*/
const Tracks = () => {
  const t = useStrings(strings)
  const titleId = useId()
  const list = useMusicInfiniteList('tracks')

  return (
    <Page
      title={<span id={titleId}>{t('tracks.title')}</span>}
      data-testid="tracks-page"
      actions={(
        <ListToolbar
          toolbar={list.toolbar}
          defaults={list.defaults}
          count={list.total ? t(list.total === 1 ? 'tracks.count.one' : 'tracks.count.other', { num: formatWithCommas(list.total) }) : undefined}
          orderBy={MUSIC_LISTS.tracks.orderBy.map((id) => ({ id, label: t.dynamic(`tracks.order-by.${id}`, id) }))}
        />
      )}
    >
      {list.ready ? <TracksList key={list.listKey} labelledBy={titleId} onTotal={list.onTotal} /> : <Loading />}
    </Page>
  )
}

export default Tracks
