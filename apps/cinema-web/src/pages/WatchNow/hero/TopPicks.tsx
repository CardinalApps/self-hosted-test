import Carousel from '@cardinalapps/ui/src/components/interaction/Carousel'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'

import PosterTile from '../../../components/PosterTile'
import useMoviePlayback from '../../../hooks/useMoviePlayback'

import type { HeroPick } from './useHeroPicks'
import i18n from '../i18n.json'

export const TOP_PICK_WIDTH = 185
const TOP_PICK_GAP = 18

type TopPicksProps = {
  picks: HeroPick[],
}

// The row of posters along the foot of the hero
function TopPicks({ picks }: TopPicksProps) {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const playMovie = useMoviePlayback()

  return (
    <Carousel
      className="watch-now-top-picks-carousel"
      title={t('top-picks.title')}
      next
      prev
      glass
      itemWidth={`${TOP_PICK_WIDTH + TOP_PICK_GAP}px`}
      itemsPerSlide={3}
      gap={`${TOP_PICK_GAP}px`}
      items={picks.map((pick) => pick.kind === 'movie'
        ? (
          <PosterTile
            key={pick.id}
            testId="top-pick-tile"
            width={TOP_PICK_WIDTH}
            title={pick.movie.title}
            subtitle={pick.movie.year ? String(pick.movie.year) : undefined}
            artworkSrc={movieArtworkUrl(pick.id, 'poster', 'medium_nocrop')}
            to={appUrl('movie', { params: { ':id': pick.id } })}
            watched={pick.movie.watched}
            onPlay={() => playMovie(pick.id)}
          />
        )
        : (
          <PosterTile
            key={pick.id}
            testId="top-pick-tile"
            width={TOP_PICK_WIDTH}
            title={pick.show.title}
            subtitle={pick.show.year ? String(pick.show.year) : undefined}
            artworkSrc={tvArtworkUrl('show', pick.id, 'poster', 'medium_nocrop')}
            to={appUrl('show', { params: { ':id': pick.id } })}
          />
        ),
      )}
    />
  )
}

export default TopPicks
