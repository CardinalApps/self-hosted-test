import { useMemo } from 'react'

import Carousel from '@cardinalapps/ui/src/components/interaction/Carousel'
import ProceduralLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Procedural'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetContinueWatchingQuery, useGetNextUpQuery } from '@cardinalapps/ui/src/store/apis/cinemaHistory'
import type { CinemaHistoryEntry, CinemaNextUpEntry } from '@cardinalapps/ui/src/store/types/cinema'

import PosterTile from '../../../components/PosterTile'
import useHydratedPlayback from '../../../hooks/useHydratedPlayback'
import useEpisodeRunPlayback from '../../../hooks/useEpisodeRunPlayback'

import { SHELF_GAP, SHELF_ITEM_WIDTH, SHELF_POSTER_WIDTH, SHELF_SIZE } from './shelf'
import i18n from '../i18n.json'

type ShelfEntry =
  | { kind: 'in-progress', at: string, showId: string | null, entry: CinemaHistoryEntry }
  | { kind: 'next-up', at: string, showId: string, entry: CinemaNextUpEntry }

/**
 * Everything the viewer is partway through, and the next episode of every show they are keeping up with, as
 * one row ordered by when they last watched. A show with an episode in progress offers that episode rather
 * than the one after it.
 */
function ContinueWatchingShelf() {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const playVideos = useHydratedPlayback()
  const playRun = useEpisodeRunPlayback()
  const { data: inProgress } = useGetContinueWatchingQuery({ take: SHELF_SIZE, skip: 0 })
  const { data: nextUp } = useGetNextUpQuery({ take: SHELF_SIZE, skip: 0 })

  const entries = useMemo(() => {
    const started: ShelfEntry[] = (inProgress?.[0] ?? []).map((entry) => ({
      kind: 'in-progress',
      at: entry.updatedAt,
      showId: entry.episode?.season?.show?.tvShowId ?? null,
      entry,
    }))
    const startedShows = new Set(started.map((item) => item.showId).filter(Boolean))
    const upNext: ShelfEntry[] = (nextUp?.[0] ?? [])
      .filter((entry) => !startedShows.has(entry.show.tvShowId))
      .map((entry) => ({ kind: 'next-up', at: entry.lastCompletedAt, showId: entry.show.tvShowId, entry }))

    return [...started, ...upNext]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, SHELF_SIZE)
  }, [inProgress, nextUp])

  if (!entries.length) {
    return null
  }

  // One poster for an in-progress movie or episode; an episode wears its season's poster, else its show's
  const renderInProgress = ({ entry }: Extract<ShelfEntry, { kind: 'in-progress' }>) => {
    const episode = entry.episode
    const show = episode?.season?.show

    if (episode) {
      return (
        <PosterTile
          key={entry.playbackEntryId}
          testId="continue-watching-tile"
          width={SHELF_POSTER_WIDTH}
          title={show?.title || episode.title || ''}
          subtitle={t('episode-label', { season: episode.season?.number ?? 0, episode: episode.number })}
          progress={entry.progress}
          artworkSrc={[
            episode.season && tvArtworkUrl('season', episode.season.tvSeasonId, 'poster', 'medium_nocrop'),
            show && tvArtworkUrl('show', show.tvShowId, 'poster', 'medium_nocrop'),
          ]}
          to={show ? appUrl('show', { params: { ':id': show.tvShowId } }) : undefined}
          onPlay={entry.video?.videoId ? () => playVideos([{
            videoId: entry.video.videoId,
            kind: 'episode',
            title: episode.title || show?.title || '',
            subtitle: show?.title,
            resumeAtSeconds: entry.positionSeconds,
          }]) : undefined}
        />
      )
    }

    return (
      <PosterTile
        key={entry.playbackEntryId}
        testId="continue-watching-tile"
        width={SHELF_POSTER_WIDTH}
        title={entry.movie?.title ?? ''}
        subtitle={entry.movie?.year ? String(entry.movie.year) : undefined}
        progress={entry.progress}
        artworkSrc={entry.movie ? movieArtworkUrl(entry.movie.movieId, 'poster', 'medium_nocrop') : undefined}
        to={entry.movie ? appUrl('movie', { params: { ':id': entry.movie.movieId } }) : undefined}
        onPlay={entry.video?.videoId ? () => playVideos([{
          videoId: entry.video.videoId,
          kind: 'movie',
          title: entry.movie?.title ?? '',
          resumeAtSeconds: entry.positionSeconds,
        }]) : undefined}
      />
    )
  }

  // The next episode of a show, which queues the rest of the show behind it when played
  const renderNextUp = ({ entry }: Extract<ShelfEntry, { kind: 'next-up' }>) => (
    <PosterTile
      key={`${entry.show.tvShowId}-${entry.episode.tvEpisodeId}`}
      testId="continue-watching-tile"
      width={SHELF_POSTER_WIDTH}
      title={entry.show.title}
      subtitle={t('episode-label', { season: entry.seasonNumber, episode: entry.episode.number })}
      badge={t('next-up.badge')}
      artworkSrc={tvArtworkUrl('show', entry.show.tvShowId, 'poster', 'medium_nocrop')}
      to={appUrl('show', { params: { ':id': entry.show.tvShowId } })}
      onPlay={() => playRun({
        showId: entry.show.tvShowId,
        fromEpisodeId: entry.episode.tvEpisodeId,
        showTitle: entry.show.title,
      })}
    />
  )

  return (
    <ProceduralLayout.Block size="natural" flush>
      <Carousel
        title={t('continue-watching.title')}
        next
        prev
        itemWidth={SHELF_ITEM_WIDTH}
        itemsPerSlide={2}
        gap={`${SHELF_GAP}px`}
        items={entries.map((item) => item.kind === 'in-progress' ? renderInProgress(item) : renderNextUp(item))}
      />
    </ProceduralLayout.Block>
  )
}

export default ContinueWatchingShelf
