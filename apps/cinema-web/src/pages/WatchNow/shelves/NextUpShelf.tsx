import Carousel from '@cardinalapps/ui/src/components/interaction/Carousel'
import ProceduralLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Procedural'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetNextUpQuery } from '@cardinalapps/ui/src/store/apis/cinemaHistory'

import PosterTile from '../../../components/PosterTile'
import useEpisodeRunPlayback from '../../../hooks/useEpisodeRunPlayback'

import i18n from '../i18n.json'

const SHELF_SIZE = 20

/**
 * The next episode of every show the viewer is partway through. Pressing play queues the rest of
 * the show behind it, so an evening of episodes keeps going on its own.
 */
function NextUpShelf() {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const playRun = useEpisodeRunPlayback()
  const { data } = useGetNextUpQuery({ take: SHELF_SIZE, skip: 0 })
  const entries = Array.isArray(data) ? data[0] : []

  if (!entries.length) {
    return null
  }

  return (
    <ProceduralLayout.Block size="natural" flush>
      <Carousel
        title={t('next-up.title')}
        next
        prev
        itemWidth="260px"
        itemsPerSlide={2}
        gap="20px"
        items={entries.map((entry) => (
          <PosterTile
            key={`${entry.show.tvShowId}-${entry.episode.tvEpisodeId}`}
            testId="next-up-tile"
            wide
            width={260}
            title={entry.episode.title || entry.show.title}
            subtitle={`${entry.show.title} · ${t('episode-label', { season: entry.seasonNumber, episode: entry.episode.number })}`}
            artworkSrc={tvArtworkUrl('episode', entry.episode.tvEpisodeId, 'still', 'medium_nocrop')}
            to={appUrl('show', { params: { ':id': entry.show.tvShowId } })}
            onPlay={() => playRun({
              showId: entry.show.tvShowId,
              fromEpisodeId: entry.episode.tvEpisodeId,
              showTitle: entry.show.title,
            })}
          />
        ))}
      />
    </ProceduralLayout.Block>
  )
}

export default NextUpShelf
