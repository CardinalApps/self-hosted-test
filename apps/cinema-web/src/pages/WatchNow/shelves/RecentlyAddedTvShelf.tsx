import Carousel from '@cardinalapps/ui/src/components/interaction/Carousel'
import ProceduralLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Procedural'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import { tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetRecentlyAddedTvQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import type { RecentlyAddedTvItem } from '@cardinalapps/ui/src/store/types/cinema'

import PosterTile from '../../../components/PosterTile'
import useEpisodeRunPlayback from '../../../hooks/useEpisodeRunPlayback'

import { SHELF_GAP, SHELF_ITEM_WIDTH, SHELF_POSTER_WIDTH, SHELF_SIZE } from './shelf'
import i18n from '../i18n.json'

/**
 * What arrived lately, as the server grouped it: a lone episode, a season's worth, or a whole series, each
 * wearing a poster rather than a frame from the episode.
 */
function RecentlyAddedTvShelf() {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const playRun = useEpisodeRunPlayback()
  const libraries = useAppSelector(librarySelectors.current)
  const { data } = useGetRecentlyAddedTvQuery({
    take: SHELF_SIZE,
    skip: 0,
    ...(libraries?.length ? { libraries } : {}),
  })
  const items = Array.isArray(data) ? data[0] : []

  if (!items.length) {
    return null
  }

  // What the card says under the show's name
  const subtitleOf = (item: RecentlyAddedTvItem) => {
    if (item.kind === 'episode' && item.episode) {
      return t('episode-label', { season: item.season?.number ?? 0, episode: item.episode.number })
    }

    if (item.kind === 'season' && item.season) {
      return t('recently-added-tv.season', { season: item.season.number, count: item.episodeCount })
    }

    return t(item.episodeCount === 1 ? 'recently-added-tv.episode' : 'recently-added-tv.episodes', { count: item.episodeCount })
  }

  return (
    <ProceduralLayout.Block size="natural" flush>
      <Carousel
        title={t('recently-added-tv.title')}
        next
        prev
        itemWidth={SHELF_ITEM_WIDTH}
        itemsPerSlide={2}
        gap={`${SHELF_GAP}px`}
        items={items.map((item) => (
          <PosterTile
            key={`${item.kind}-${item.show.tvShowId}-${item.season?.tvSeasonId ?? ''}-${item.episode?.tvEpisodeId ?? ''}`}
            testId="recently-added-tv-tile"
            width={SHELF_POSTER_WIDTH}
            title={item.show.title}
            subtitle={subtitleOf(item)}
            artworkSrc={item.poster ? tvArtworkUrl(item.poster.ownerType, item.poster.ownerId, 'poster', 'medium_nocrop') : undefined}
            to={appUrl('show', { params: { ':id': item.show.tvShowId } })}
            onPlay={item.kind === 'episode' && item.episode ? () => playRun({
              showId: item.show.tvShowId,
              fromEpisodeId: item.episode.tvEpisodeId,
              showTitle: item.show.title,
              only: true,
            }) : undefined}
          />
        ))}
      />
    </ProceduralLayout.Block>
  )
}

export default RecentlyAddedTvShelf
