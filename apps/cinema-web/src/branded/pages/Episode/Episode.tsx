import { useState } from 'react'
import { generatePath, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@cardinalapps/branding/button'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { DetailBackdrop } from '@cardinalapps/ui/media/DetailBackdrop'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { Entrance } from '@cardinalapps/ui/shell/Motion'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { artworkVersion, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetEpisodeQuery, useGetShowQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import type { TvEpisodeDetail } from '@cardinalapps/ui/src/store/types/cinema'

import * as routes from '../../../routes'
import { ArtworkCredit } from '../../artwork'
import { airDate, duration, joinFacts } from '../../detail/format'
import { Actions, ArtFrame, Body, DetailHead, detailPage, Eyebrow, Facts, Title, useDetailWords, useVersionsSheet } from '../../detail/kit'
import { failureOf, usePlayOnArrival } from '../../detail/usePlayOnArrival'
import type { Arrival } from '../../detail/usePlayOnArrival'
import { resumePoint, resumeVersion } from '../../detail/versions'
import { episodeCode, usePlay } from '../../player'
import strings from './i18n'

const EpisodeView = ({ episode }: { episode: TvEpisodeDetail }) => {
  const t = useStrings(strings)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { t: detail, versionName, partsLabel, resumeLabel } = useDetailWords()
  const openVersions = useVersionsSheet()
  const play = usePlay()
  const [picked, setPicked] = useState<number | null>(null)

  const show = episode.show ?? episode.season?.show
  const showTitle = show?.title ?? ''
  // The episode carries its own still's rows only; the backdrop drawn is the show's, credited from the show's rows.
  const { data: showDetail } = useGetShowQuery({ id: show?.tvShowId ?? '' }, { skip: !show?.tvShowId })
  const drawn = [
    ...(episode.artwork ?? []).filter((row) => row.kind === 'still'),
    ...(showDetail?.artwork ?? []).filter((row) => row.kind === 'backdrop'),
  ]
  const versions = episode.versions ?? []
  const versionIndex = picked !== null && picked < versions.length ? picked : resumeVersion(episode)
  const version = versions[versionIndex]
  const point = resumePoint(episode, versionIndex)
  const code = episodeCode(episode.season?.number, episode.number, episode.endNumber)
  const title = episode.title || t('episode.fallback', { number: episode.number ?? 0 })
  const still = episode.artwork?.some((row) => row.kind === 'still')
    ? tvArtworkUrl('episode', episode.tvEpisodeId, 'still', { size: 'medium_nocrop', version: artworkVersion(episode.artwork, 'still') })
    : null

  const facts = joinFacts([
    code,
    airDate(episode.airDate),
    duration(episode.runtimeSeconds ?? version?.durationSeconds),
    version ? versionName(version) : null,
    partsLabel(version),
  ])

  return (
    <div data-testid="episode-page" data-episode-id={episode.tvEpisodeId} className={detailPage}>
      <DetailBackdrop art={show?.tvShowId ? tvArtworkUrl('show', show.tvShowId, 'backdrop', 'large_nocrop') : null} paletteKey={showTitle || title} />
      <DetailHead frame="still" art={<ArtFrame art={still} frame="still" title={showTitle || title} />}>
        <Eyebrow>{showTitle}</Eyebrow>
        <Title data-testid="episode-page-title">{title}</Title>
        <Facts data-testid="episode-page-facts">{facts}</Facts>
        <Body lines={5} gap="mt-m">{episode.overview}</Body>
        <Actions>
          {(point || !!version?.parts.length) && (
            <Button intent="primary" size="md" data-testid="episode-page-play" data-action={point ? 'resume' : 'play'} onClick={() => { void play.episode(episode, { versionIndex }) }}>
              {point ? resumeLabel(point) : detail('detail.play')}
            </Button>
          )}
          {point && (
            <Button intent="secondary" size="md" data-testid="episode-page-start-over" onClick={() => { void play.episode(episode, { versionIndex, fromStart: true }) }}>{detail('detail.start-over')}</Button>
          )}
          {versions.length > 1 && (
            <Button intent="secondary" size="md" data-testid="episode-page-versions" onClick={(event) => openVersions(versions, versionIndex, setPicked, event)}>
              {detail('detail.versions')}
            </Button>
          )}
          {params.get('from') !== 'show' && show?.tvShowId && (
            <Button intent="secondary" size="md" data-testid="episode-page-go-to-show" onClick={() => navigate(generatePath(routes.SHOW, { id: show.tvShowId }))}>
              {t('episode.go-to-show')}
            </Button>
          )}
        </Actions>
      </DetailHead>

      <ArtworkCredit artwork={drawn} kinds={['still', 'backdrop']} />
    </div>
  )
}

// An episode, opened from its show: `routes.EPISODE`, `:id`. `?from=show` drops "Go to show"; `?play=1` plays it on arrival.
const Episode = () => {
  const t = useStrings(strings)
  const { id = '' } = useParams()
  const loadError = useLoadError()
  const play = usePlay()
  const { data: episode, error, isLoading, isFetching, refetch } = useGetEpisodeQuery({ id })

  let arrival: Arrival = null
  if (error && !isFetching) {
    arrival = failureOf(error, 'no-episode', () => { void refetch() })
  } else if (episode && !isFetching) {
    const versionIndex = resumeVersion(episode)
    arrival = episode.versions?.[versionIndex]?.parts.length
      ? { play: () => { void play.episode(episode, { versionIndex }) } }
      : { failure: 'no-file' }
  }
  usePlayOnArrival(arrival)

  const content = () => {
    if (isLoading) {
      return <StateView kind="loading" />
    }

    if (!episode || error) {
      const e = loadError(error, t('episode.what'), { detail: true })
      return <div className={gutter}><StateView kind="error" {...e} onRetry={e.retry ? refetch : undefined} /></div>
    }

    return <EpisodeView key={episode.tvEpisodeId} episode={episode} />
  }

  return <Entrance ready={!isLoading} resetKey={id}>{content()}</Entrance>
}

export default Episode
