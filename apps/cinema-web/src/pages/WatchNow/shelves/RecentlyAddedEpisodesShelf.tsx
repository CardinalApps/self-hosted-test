import Carousel from '@cardinalapps/ui/src/components/interaction/Carousel'
import ProceduralLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Procedural'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import { tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetEpisodesQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'

import PosterTile from '../../../components/PosterTile'
import useHydratedPlayback from '../../../hooks/useHydratedPlayback'

import i18n from '../i18n.json'

const SHELF_SIZE = 20

function RecentlyAddedEpisodesShelf() {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const playVideos = useHydratedPlayback()
  const libraries = useAppSelector(librarySelectors.current)
  const { data } = useGetEpisodesQuery({
    orderBy: 'createdAt',
    order: 'DESC',
    take: SHELF_SIZE,
    ...(libraries?.length ? { libraries } : {}),
  })
  const episodes = Array.isArray(data) ? data[0] : []

  if (!episodes.length) {
    return null
  }

  return (
    <ProceduralLayout.Block size="natural" flush>
      <Carousel
        title={t('recently-added-episodes.title')}
        next
        prev
        itemWidth="260px"
        itemsPerSlide={2}
        gap="20px"
        items={episodes.map((episode) => {
          const show = episode.season?.show
          const title = episode.title || show?.title || ''

          return (
            <PosterTile
              key={episode.tvEpisodeId}
              testId="recent-episode-tile"
              wide
              width={260}
              title={title}
              subtitle={[show?.title, t('episode-label', { season: episode.seasonNumber, episode: episode.number })]
                .filter(Boolean)
                .join(' · ')}
              artworkSrc={tvArtworkUrl('episode', episode.tvEpisodeId, 'still', 'medium_nocrop')}
              to={show ? appUrl('show', { params: { ':id': show.tvShowId } }) : undefined}
              watched={!!episode.progress?.completed}
              progress={episode.progress?.progress}
              onPlay={episode.videos?.[0]?.videoId ? () => playVideos([{
                videoId: episode.videos[0].videoId,
                kind: 'episode',
                title,
                subtitle: show?.title,
                resumeAtSeconds: episode.progress && !episode.progress.completed
                  ? episode.progress.positionSeconds
                  : undefined,
              }]) : undefined}
            />
          )
        })}
      />
    </ProceduralLayout.Block>
  )
}

export default RecentlyAddedEpisodesShelf
