import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import Spotlight from '@cardinalapps/ui/src/components/interaction/Spotlight'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'

import useMoviePlayback from '../../../hooks/useMoviePlayback'
import { formatDuration } from '../../../utils/duration'

import { backdropSizeOf } from './useHeroPicks'
import type { HeroPick } from './useHeroPicks'
import i18n from '../i18n.json'

type HeroSpotlightProps = {
  picks: HeroPick[],
}

// The hero's spotlight picks, one at a time over their own backdrops, paged with the arrows beside the kicker
function HeroSpotlight({ picks }: HeroSpotlightProps) {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const navigate = useNavigate()
  const playMovie = useMoviePlayback()
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState<1 | -1>(1)

  const pick = picks[index % picks.length]

  // Steps through the picks in either direction, wrapping at the ends
  const step = (by: 1 | -1) => {
    setDirection(by)
    setIndex((current) => (current + by + picks.length) % picks.length)
  }

  const link = pick.kind === 'movie'
    ? appUrl('movie', { params: { ':id': pick.id } })
    : appUrl('show', { params: { ':id': pick.id } })

  const facts = pick.kind === 'movie'
    ? [
        pick.movie.year && String(pick.movie.year),
        pick.movie.runtimeSeconds && formatDuration(pick.movie.runtimeSeconds),
        pick.movie.contentRating,
      ]
    : [
        pick.show.year && String(pick.show.year),
        t(pick.show.seasonCount === 1 ? 'hero.season' : 'hero.seasons', { count: pick.show.seasonCount }),
        pick.show.contentRating,
      ]

  return (
    <Spotlight
      variant="hero"
      className="watch-now-spotlight"
      kicker={t('hero.kicker')}
      slideKey={`${pick.kind}-${pick.id}`}
      slideDirection={direction}
      controls={picks.length > 1 && (
        <>
          <Button
            className="glass watch-now-spotlight-step"
            icon="fas fa-angle-left"
            circleIcon
            title={t('hero.previous')}
            data-testid="spotlight-previous"
            onClick={() => step(-1)}
          />
          <Button
            className="glass watch-now-spotlight-step"
            icon="fas fa-angle-right"
            circleIcon
            title={t('hero.next')}
            data-testid="spotlight-next"
            onClick={() => step(1)}
          />
        </>
      )}
      title={pick.kind === 'movie' ? pick.movie.title : pick.show.title}
      titleLink={link}
      image={pick.kind === 'movie'
        ? movieArtworkUrl(pick.id, 'backdrop', backdropSizeOf(pick))
        : tvArtworkUrl('show', pick.id, 'backdrop', backdropSizeOf(pick))
      }
      stats={facts.filter(Boolean).map((fact, i) => (
        <span key={i} className="watch-now-spotlight-fact">{fact}</span>
      ))}
      description={pick.kind === 'movie' ? pick.movie.overview : pick.show.overview}
      actions={(
        <>
          {pick.kind === 'movie' && (
            <Button
              className="watch-now-spotlight-play"
              icon="fas fa-play"
              onClick={() => playMovie(pick.id)}
            >
              {t('hero.play')}
            </Button>
          )}
          <Button className="glass" icon="fas fa-info-circle" onClick={() => navigate(link)}>
            {t('hero.more-info')}
          </Button>
        </>
      )}
    />
  )
}

export default HeroSpotlight
