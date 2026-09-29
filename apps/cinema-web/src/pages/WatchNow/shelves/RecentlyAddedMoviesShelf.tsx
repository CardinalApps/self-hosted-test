import Carousel from '@cardinalapps/ui/src/components/interaction/Carousel'
import ProceduralLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Procedural'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import { movieArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetMoviesQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'

import PosterTile from '../../../components/PosterTile'
import useMoviePlayback from '../../../hooks/useMoviePlayback'

import { SHELF_GAP, SHELF_ITEM_WIDTH, SHELF_POSTER_WIDTH, SHELF_SIZE } from './shelf'
import i18n from '../i18n.json'

// Newest first by index date, which is what "recently added" means for a library of files
function RecentlyAddedMoviesShelf() {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const playMovie = useMoviePlayback()
  const libraries = useAppSelector(librarySelectors.current)
  const { data } = useGetMoviesQuery({
    orderBy: 'createdAt',
    order: 'DESC',
    take: SHELF_SIZE,
    artwork: true,
    ...(libraries?.length ? { libraries } : {}),
  })
  const movies = Array.isArray(data) ? data[0] : []

  if (!movies.length) {
    return null
  }

  return (
    <ProceduralLayout.Block size="natural" flush>
      <Carousel
        title={t('recently-added-movies.title')}
        next
        prev
        itemWidth={SHELF_ITEM_WIDTH}
        itemsPerSlide={2}
        gap={`${SHELF_GAP}px`}
        items={movies.map((movie) => (
          <PosterTile
            key={movie.movieId}
            testId="recent-movie-tile"
            width={SHELF_POSTER_WIDTH}
            title={movie.title}
            subtitle={movie.year ? String(movie.year) : undefined}
            artworkSrc={movie.artwork?.length ? movieArtworkUrl(movie.movieId, 'poster', 'medium_nocrop') : undefined}
            to={appUrl('movie', { params: { ':id': movie.movieId } })}
            watched={movie.watched}
            onPlay={() => playMovie(movie.movieId)}
          />
        ))}
      />
    </ProceduralLayout.Block>
  )
}

export default RecentlyAddedMoviesShelf
