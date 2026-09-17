import Carousel from '@cardinalapps/ui/src/components/interaction/Carousel'
import ProceduralLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Procedural'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetContinueWatchingQuery } from '@cardinalapps/ui/src/store/apis/cinemaHistory'

import PosterTile from '../../../components/PosterTile'
import useHydratedPlayback from '../../../hooks/useHydratedPlayback'

import i18n from '../i18n.json'

const SHELF_SIZE = 20

/**
 * Everything the viewer started and has not finished, newest first. Worked out by the server from
 * their own history the moment the page opens, so finishing something moves the shelf on at once.
 */
function ContinueWatchingShelf() {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const playVideos = useHydratedPlayback()
  const { data } = useGetContinueWatchingQuery({ take: SHELF_SIZE, skip: 0 })
  const entries = Array.isArray(data) ? data[0] : []

  if (!entries.length) {
    return null
  }

  return (
    <ProceduralLayout.Block size="natural" flush>
      <Carousel
        title={t('continue-watching.title')}
        next
        prev
        itemWidth="200px"
        itemsPerSlide={2}
        gap="20px"
        items={entries.map((entry) => {
          const show = entry.episode?.season?.show
          const isEpisode = !!entry.episode
          const title = isEpisode ? (entry.episode.title || show?.title || '') : (entry.movie?.title ?? '')
          const subtitle = isEpisode
            ? t('episode-label', { season: entry.episode.season?.number ?? 0, episode: entry.episode.number })
            : (entry.movie?.year ? String(entry.movie.year) : undefined)

          return (
            <PosterTile
              key={entry.playbackEntryId}
              testId="continue-watching-tile"
              title={title}
              subtitle={subtitle}
              wide={isEpisode}
              width={isEpisode ? 260 : 200}
              progress={entry.progress}
              artworkSrc={isEpisode
                ? tvArtworkUrl('episode', entry.episode.tvEpisodeId, 'still', 'medium_nocrop')
                : entry.movie ? movieArtworkUrl(entry.movie.movieId, 'poster', 'medium_nocrop') : undefined
              }
              to={isEpisode
                ? (show ? appUrl('show', { params: { ':id': show.tvShowId } }) : undefined)
                : (entry.movie ? appUrl('movie', { params: { ':id': entry.movie.movieId } }) : undefined)
              }
              onPlay={entry.video?.videoId ? () => playVideos([{
                videoId: entry.video.videoId,
                kind: isEpisode ? 'episode' : 'movie',
                title,
                subtitle: isEpisode ? show?.title : undefined,
                resumeAtSeconds: entry.positionSeconds,
              }]) : undefined}
            />
          )
        })}
      />
    </ProceduralLayout.Block>
  )
}

export default ContinueWatchingShelf
