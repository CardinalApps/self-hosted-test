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
import { MUSIC_LISTS, useMusicInfiniteList } from '../../hooks/useMusicInfiniteList'
import strings from './i18n'

const LOADING_ROWS = 12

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

/*
  Every track in the chosen libraries, one line each, in the order the legacy Tracks toolbar keeps.
  Play plays the track alone, as the legacy row does.
*/
const Tracks = () => {
  const t = useStrings(strings)
  const titleId = useId()
  const { toolbar, query, defaults, virtualViewName } = useMusicInfiniteList('tracks', useTracksInfiniteQuery)
  const total = query.data?.pages?.[0]?.[1]
  const empty = query.isSuccess && !total

  return (
    <Page
      title={<span id={titleId}>{t('tracks.title')}</span>}
      data-testid="tracks-page"
      actions={(
        <ListToolbar
          toolbar={toolbar}
          defaults={defaults}
          count={total ? t(total === 1 ? 'tracks.count.one' : 'tracks.count.other', { num: formatWithCommas(total) }) : undefined}
          orderBy={MUSIC_LISTS.tracks.orderBy.map((id) => ({ id, label: t.dynamic(`tracks.order-by.${id}`, id) }))}
        />
      )}
    >
      {empty && <EmptyState icon={MusicNoteIcon} title={t('tracks.empty.title')} data-testid="tracks-empty">{t('tracks.empty.message')}</EmptyState>}
      {query.isLoading && (
        <div aria-hidden="true" data-testid="tracks-loading">
          {Array.from({ length: LOADING_ROWS }, (_, i) => <TrackRowSkeleton key={i} />)}
        </div>
      )}
      {!empty && !query.isLoading && (
        <VirtualList
          virtualViewName={virtualViewName}
          data={query.data}
          paging={query}
          placeholder={<TrackRowSkeleton />}
          renderItem={renderTrack}
          aria-labelledby={titleId}
          data-testid="tracks-list"
        />
      )}
    </Page>
  )
}

export default Tracks
