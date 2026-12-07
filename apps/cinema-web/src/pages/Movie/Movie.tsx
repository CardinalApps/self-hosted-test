import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '@cardinalapps/branding/button'
import { Icon, ImageIcon } from '@cardinalapps/branding/icon'
import { DetailBackdrop } from '@cardinalapps/ui/media/DetailBackdrop'
import { GenreTags } from '@cardinalapps/ui/media/GenreTags'
import { PosterCard } from '@cardinalapps/ui/media/PosterCard'
import { Shelf } from '@cardinalapps/ui/media/Shelf'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { Entrance } from '@cardinalapps/ui/shell/Motion'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { artworkVersion, movieArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetMovieQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import type { MovieDetail } from '@cardinalapps/ui/src/store/types/cinema'

import { ArtworkCredit, useArtworkPicker } from '../../artwork'
import artworkStrings from '../../artwork/i18n'
import { duration, extraKind, joinFacts } from '../../detail/format'
import { Actions, ArtFrame, Body, DetailHead, detailPage, Facts, Tagline, Title, useDetailWords, useVersionsSheet } from '../../detail/kit'
import { failureOf, usePlayOnArrival } from '../../detail/usePlayOnArrival'
import type { Arrival } from '../../detail/usePlayOnArrival'
import { resumePoint, resumeVersion } from '../../detail/versions'
import { usePlay } from '../../player'
import strings from './i18n'

const art = (movie: MovieDetail, kind: 'poster' | 'backdrop', size: 'medium_nocrop' | 'large_nocrop') => (
  movie.artwork?.some((row) => row.kind === kind)
    ? movieArtworkUrl(movie.movieId, kind, { size, version: artworkVersion(movie.artwork, kind) })
    : null
)

const MovieView = ({ movie }: { movie: MovieDetail }) => {
  const words = useDetailWords()
  const { t, versionName, partsLabel, resumeLabel } = words
  const openVersions = useVersionsSheet()
  const play = usePlay()
  const [picked, setPicked] = useState<number | null>(null)
  const artworkWords = useStrings(artworkStrings)
  const canChangeArtwork = useHasCapability('CinemaArtwork.Update')
  const artwork = useArtworkPicker()

  const versions = movie.versions ?? []
  const versionIndex = picked !== null && picked < versions.length ? picked : resumeVersion(movie)
  const version = versions[versionIndex]
  const point = resumePoint(movie, versionIndex)
  const poster = art(movie, 'poster', 'medium_nocrop')

  const facts = joinFacts([
    movie.year,
    movie.contentRating,
    duration(version?.durationSeconds ?? movie.runtimeSeconds),
    version ? versionName(version) : movie.primaryVersionLabel,
    partsLabel(version),
    movie.studio,
  ])

  return (
    <div data-testid="movie-page" data-movie-id={movie.movieId} className={detailPage}>
      <DetailBackdrop art={art(movie, 'backdrop', 'large_nocrop')} paletteKey={movie.title} />
      <DetailHead frame="poster" art={<ArtFrame art={poster} frame="poster" title={movie.title} />}>
        <Title data-testid="movie-page-title">{movie.title}</Title>
        <Facts data-testid="movie-page-facts">{facts}</Facts>
        <Tagline>{movie.tagline}</Tagline>
        <Body lines={4}>{movie.overview}</Body>
        {!!movie.genres?.length && (
          <GenreTags data-testid="movie-page-genres" names={movie.genres.map((genre) => genre.name)} className="mt-m" />
        )}
        <Actions>
          {(point || !!version?.parts.length) && (
            <Button intent="primary" size="md" data-testid="movie-page-play" data-action={point ? 'resume' : 'play'} onClick={() => { void play.movie(movie, { versionIndex }) }}>
              {point ? resumeLabel(point) : t('detail.play')}
            </Button>
          )}
          {point && (
            <Button intent="secondary" size="md" data-testid="movie-page-start-over" onClick={() => { void play.movie(movie, { versionIndex, fromStart: true }) }}>{t('detail.start-over')}</Button>
          )}
          {versions.length > 1 && (
            <Button intent="secondary" size="md" data-testid="movie-page-versions" onClick={(event) => openVersions(versions, versionIndex, setPicked, event)}>
              {t('detail.versions')}
            </Button>
          )}
          {canChangeArtwork && (
            <Button intent="ghost" size="md" data-testid="movie-page-artwork" onClick={(event) => artwork.open({ ownerType: 'movie', id: movie.movieId }, movie.title, event)}>
              <Icon icon={ImageIcon} />
              {artworkWords('artwork.change')}
            </Button>
          )}
        </Actions>
      </DetailHead>

      {!!movie.extras?.length && (
        <Shelf title={t('detail.extras')} shape="landscape" shelfId="extras">
          {movie.extras.map((extra) => (
            <PosterCard
              key={extra.videoId}
              shape="landscape"
              cardKey={`extra:${extra.videoId}`}
              title={extra.extraTitle || extra.fileName}
              subtitle={joinFacts([extraKind(extra.extraType), duration(extra.video?.durationSeconds)]) || undefined}
              paletteKey={movie.title}
              onClick={() => { void play.extra(extra) }}
            />
          ))}
        </Shelf>
      )}

      <ArtworkCredit artwork={movie.artwork} kinds={['poster', 'backdrop']} />
      {artwork.picker}
    </div>
  )
}

// A movie, opened from Movies or Watch Now: `routes.MOVIE`, `:id`. `?play=1` plays it on arrival.
const Movie = () => {
  const t = useStrings(strings)
  const { id = '' } = useParams()
  const loadError = useLoadError()
  const play = usePlay()
  const { data: movie, error, isLoading, isFetching, refetch } = useGetMovieQuery({ id })

  let arrival: Arrival = null
  if (error && !isFetching) {
    arrival = failureOf(error, 'no-movie', () => { void refetch() })
  } else if (movie && !isFetching) {
    const versionIndex = resumeVersion(movie)
    arrival = movie.versions?.[versionIndex]?.parts.length
      ? { play: () => { void play.movie(movie, { versionIndex }) } }
      : { failure: 'no-file' }
  }
  usePlayOnArrival(arrival)

  const content = () => {
    if (isLoading) {
      return <StateView kind="loading" />
    }

    if (!movie || error) {
      const e = loadError(error, t('movie.what'), { detail: true })
      return <div className={gutter}><StateView kind="error" {...e} onRetry={e.retry ? refetch : undefined} /></div>
    }

    return <MovieView key={movie.movieId} movie={movie} />
  }

  return <Entrance ready={!isLoading} resetKey={id}>{content()}</Entrance>
}

export default Movie
