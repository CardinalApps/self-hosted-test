import { useContext, useState } from 'react'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Card from '@cardinalapps/ui/src/components/layout/Card'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import H5 from '@cardinalapps/ui/src/components/typography/H5'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import Tags from '@cardinalapps/ui/src/components/interaction/Tags'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'
import { probeCanPlay } from '@cardinalapps/ui/src/components/features/VideoPlayer'

import { RouterContext } from '@cardinalapps/ui/src/context/router'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { CinemaRoutes } from '@cardinalapps/ui/src/lib/net/router'
import { artworkVersion, movieArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import { useGetMovieQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import type { NetworkError } from '@cardinalapps/ui/src/components/layout/AccessError/AccessError'
import type { CinemaVersion, CinemaVideoDetail } from '@cardinalapps/ui/src/store/types/cinema'

import ArtworkPicker from '../../components/ArtworkPicker'
import ArtworkCredit from '../../components/ArtworkPicker/ArtworkCredit'
import useCinemaPlayback from '../../hooks/useCinemaPlayback'
import { codecStringOf, mimeTypeOf, versionToPlayables } from '../../lib/cinemaSources'
import { formatDuration, formatTimecode } from '../../utils/duration'

import i18n from './i18n.json'
import './styles.css'

const TOOLBAR_NAME = 'cinema-movie-toolbar'

function MoviePage() {
  const t = useStrings(i18n)
  const play = useCinemaPlayback()
  const { useParams } = useContext(RouterContext)
  const params = useParams()
  const movieId = params?.id as string
  const { data: movie, isLoading, error } = useGetMovieQuery({ id: movieId })
  const canChangeArtwork = useHasCapability('CinemaArtwork.Update')
  const [pickingArtwork, setPickingArtwork] = useState(false)

  const poster = movie?.artwork?.some((art) => art.kind === 'poster')
    ? movieArtworkUrl(movieId, 'poster', { size: 'medium_nocrop', version: artworkVersion(movie.artwork, 'poster') })
    : undefined
  const backdrop = movie?.artwork?.some((art) => art.kind === 'backdrop')
    ? movieArtworkUrl(movieId, 'backdrop', { size: 'large_nocrop', version: artworkVersion(movie.artwork, 'backdrop') })
    : undefined

  // Whether this browser can decode a version at all, asked of its first part
  const versionVerdict = (version: CinemaVersion) => {
    const video = version.parts?.[0]?.video

    return video ? probeCanPlay({ mimeType: mimeTypeOf(video), codecString: codecStringOf(video) }) : 'no'
  }

  const playVersion = (version: CinemaVersion) => play(versionToPlayables(version, {
    kind: 'movie',
    title: movie.title,
    subtitle: movie.year ? String(movie.year) : undefined,
    poster,
    resume: movie.resume,
  }))

  const playExtra = (extra: CinemaVideoDetail) => play([{
    kind: 'movie',
    part: extra,
    title: extra.extraTitle || extra.fileName,
    subtitle: movie.title,
    poster,
  }])

  const versionName = (version: CinemaVersion) => (
    [version.edition, version.versionLabel].filter(Boolean).join(' · ') || t('version.default')
  )

  return (
    <AppPage
      className="cinema-movie-page"
      layout={PAGE_LAYOUT.standard}
      pageTitle={t('title')}
      showMobileTitle={false}
      networkError={error as NetworkError}
      loading={isLoading}
      capabilities={['Movies.Read']}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          items={[[
            {
              slug: ToolbarItem.BREADCRUMBS,
              render: ToolbarItem.BREADCRUMBS,
              extra: {
                rootLink: CinemaRoutes.movies,
                crumbs: [{ label: movie?.title }],
              },
            },
          ]]}
        />
      )}
    >
      {!!movie && (
        <div className="movie-layout" data-testid="movie-detail">
          <div
            className="movie-backdrop"
            style={backdrop ? { backgroundImage: `url('${backdrop}')` } : undefined}
          >
            <div className="movie-header">
              <div className="movie-poster">
                {poster
                  ? <img src={poster} alt="" />
                  : <div className="movie-poster-placeholder"><Icon fa="fas fa-film" hoverType={null} /></div>
                }
              </div>

              <div className="movie-headline">
                <h2>{movie.title}</h2>
                <p className="movie-facts">
                  {[
                    movie.year,
                    movie.contentRating,
                    movie.runtimeSeconds ? formatDuration(movie.runtimeSeconds) : null,
                    movie.primaryVersionLabel,
                    movie.studio,
                  ].filter(Boolean).join(' · ')}
                </p>

                {!!movie.tagline && <p className="movie-tagline">{movie.tagline}</p>}
                {!!movie.overview && <p className="movie-overview">{movie.overview}</p>}

                {!!movie.genres?.length && (
                  <Tags tags={movie.genres.map((genre) => ({ label: genre.name }))} />
                )}

                <div className="movie-actions">
                  <Button
                    solid
                    data-testid="movie-play-button"
                    onClick={() => playVersion(movie.versions[0])}
                    disabled={!movie.versions?.length}
                  >
                    <Icon fa="fas fa-play" hoverType={null} />
                    <span>
                      {movie.resume && !movie.resume.completed && movie.resume.positionSeconds > 0
                        ? t('play.resume', { time: formatTimecode(movie.resume.positionSeconds) })
                        : t('play')
                      }
                    </span>
                  </Button>

                  {canChangeArtwork && (
                    <Button outline onClick={() => setPickingArtwork(true)} data-testid="movie-change-artwork">
                      <Icon fa="fas fa-image" hoverType={null} />
                      <span>{t('artwork.change')}</span>
                    </Button>
                  )}
                </div>

                <ArtworkCredit artwork={movie.artwork} />
              </div>
            </div>
          </div>

          {pickingArtwork && (
            <ArtworkPicker
              owner={{ ownerType: 'movie', id: movieId }}
              title={movie.title}
              onClose={() => setPickingArtwork(false)}
            />
          )}

          <Card className="movie-versions" padding="thin">
            <H5>{t('versions')}</H5>
            {movie.versions?.map((version) => (
              <div className="movie-version" key={version.key} data-testid="movie-version">
                <div className="movie-version-head">
                  <div>
                    <p className="movie-version-name">{versionName(version)}</p>
                    <p className="movie-version-facts">
                      {[
                        formatDuration(version.durationSeconds),
                        version.parts.length > 1 ? t('version.parts', { count: version.parts.length }) : null,
                      ].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <Button onClick={() => playVersion(version)} data-testid="movie-version-play">
                    <Icon fa="fas fa-play" hoverType={null} />
                  </Button>
                </div>

                {versionVerdict(version) === 'no' && (
                  <p className="movie-version-warning" data-testid="movie-version-unplayable">
                    <Icon fa="fas fa-exclamation-triangle" hoverType={null} />
                    <span>{t('version.unplayable')}</span>
                  </p>
                )}

                <ul className="movie-version-parts">
                  {version.parts.map((part) => (
                    <li key={part.videoId}>
                      <span className="part-name">{part.fileName}</span>
                      {!!part.subtitles?.length && (
                        <span className="part-subtitles">
                          {t('version.subtitles', {
                            list: part.subtitles.map((subtitle) => subtitle.language || subtitle.format).join(', '),
                          })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Card>

          {!!movie.extras?.length && (
            <Card className="movie-extras" padding="thin">
              <H5>{t('extras')}</H5>
              <ul>
                {movie.extras.map((extra) => (
                  <li key={extra.videoId}>
                    <Button plain onClick={() => playExtra(extra)}>
                      <Icon fa="fas fa-play" hoverType={null} />
                      <span>{extra.extraTitle || extra.fileName}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </AppPage>
  )
}

export default MoviePage
