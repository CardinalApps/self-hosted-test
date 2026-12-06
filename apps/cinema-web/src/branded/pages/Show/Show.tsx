import { useCallback, useMemo, useState } from 'react'
import { generatePath, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@cardinalapps/branding/button'
import { Icon, ImageIcon } from '@cardinalapps/branding/icon'
import { Tabs, TabsList, TabsTrigger } from '@cardinalapps/branding/tabs'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { useOptionsSheet } from '@cardinalapps/ui/forms/OptionsSheet'
import type { Anchor } from '@cardinalapps/ui/forms/OptionsSheet'
import { DetailBackdrop } from '@cardinalapps/ui/media/DetailBackdrop'
import { GenreTags } from '@cardinalapps/ui/media/GenreTags'
import { PosterCard } from '@cardinalapps/ui/media/PosterCard'
import { Shelf } from '@cardinalapps/ui/media/Shelf'
import { gutter, sansTitle } from '@cardinalapps/ui/shell/Layout'
import { Entrance } from '@cardinalapps/ui/shell/Motion'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { artworkVersion, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetShowEpisodesQuery, useGetShowQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import type { TvEpisodeListItem, TvShowDetail } from '@cardinalapps/ui/src/store/types/cinema'

import * as routes from '../../../routes'
import { ArtworkCredit, useArtworkPicker } from '../../artwork'
import artworkStrings from '../../artwork/i18n'
import { primaryEpisode, rememberedSeason, rememberSeason, seasonsOf } from '../../detail/episodes'
import type { Primary, Season } from '../../detail/episodes'
import { airDate, duration, extraKind, joinFacts } from '../../detail/format'
import { episodeCode, usePlay } from '../../player'
import { Actions, ArtFrame, Body, DetailHead, detailPage, Eyebrow, Facts, Title } from '../../detail/kit'
import { failureOf, usePlayOnArrival } from '../../detail/usePlayOnArrival'
import type { Arrival } from '../../detail/usePlayOnArrival'
import detailStrings from '../../detail/i18n'
import strings from './i18n'

// A whole show's worth: the smart button and the run need every episode, not one season's.
const ALL_EPISODES = 500

const showArt = (show: TvShowDetail, kind: 'poster' | 'backdrop', size: 'medium_nocrop' | 'large_nocrop') => (
  show.artwork?.some((row) => row.kind === kind)
    ? tvArtworkUrl('show', show.tvShowId, kind, { size, version: artworkVersion(show.artwork, kind) })
    : null
)

const isFinished = (episode: TvEpisodeListItem) => episode.progress?.completed === true

// The episode a season opens on: the show's primary when it's in this season, else its first unfinished.
const defaultEpisode = (season: Season, episodes: TvEpisodeListItem[], primary: Primary | null) => {
  if (primary && season.indices.includes(primary.index)) {
    return primary.index
  }

  return season.indices.find((index) => !isFinished(episodes[index])) ?? season.indices[0]
}

/*
  The season the page opens on: the one in the address (Back returns to it); else, as the TV does,
  the season holding the primary episode, unless the viewer picked another while the show's next
  episode was where it is now and there's nothing under way.
*/
const initialSeason = (showId: string, seasons: Season[], episodes: TvEpisodeListItem[], primary: Primary | null, asked: string | null) => {
  const inAddress = asked === null ? -1 : seasons.findIndex((season) => String(season.number) === asked)
  if (inAddress >= 0) {
    return seasons[inAddress].number
  }
  const upNext = primary ? episodes[primary.index].seasonNumber ?? 0 : -1
  const remembered = !primary || primary.kind === 'start' ? rememberedSeason(showId, upNext) : null
  if (remembered !== null && seasons.some((season) => season.number === remembered)) {
    return remembered
  }

  return seasons.find((season) => season.number === upNext)?.number ?? seasons[0]?.number ?? 0
}

type EpisodesProps = {
  show: TvShowDetail,
  episodes: TvEpisodeListItem[],
  seasons: Season[],
  primary: Primary | null,
  onPlayFrom: (index: number, only: boolean) => void,
  // Opens the picker for a season's poster; unset for an account that may not change artwork.
  onSeasonArtwork?: (seasonId: string, label: string, anchor: Anchor) => void,
}

const Episodes = ({ show, episodes, seasons, primary, onPlayFrom, onSeasonArtwork }: EpisodesProps) => {
  const t = useStrings(strings)
  const artworkWords = useStrings(artworkStrings)
  const navigate = useNavigate()
  const openSheet = useOptionsSheet()
  const [params, setParams] = useSearchParams()
  const [seasonNumber, setSeasonNumber] = useState(() => initialSeason(show.tvShowId, seasons, episodes, primary, params.get('season')))
  const season = seasons.find((each) => each.number === seasonNumber) ?? seasons[0]
  const [selected, setSelected] = useState<Record<number, number>>({})
  const selectedIndex = selected[season.number] ?? defaultEpisode(season, episodes, primary)
  const episode = episodes[selectedIndex]
  const upNextSeason = primary ? episodes[primary.index].seasonNumber ?? 0 : -1

  const seasonLabel = (each: Season) => (
    each.number === 0 ? (each.title || t('show.specials')) : (each.title || t('show.season', { number: each.number }))
  )

  const pickSeason = (value: string) => {
    const number = Number(value)
    setSeasonNumber(number)
    rememberSeason(show.tvShowId, number, upNextSeason)
    setParams((current) => {
      const next = new URLSearchParams(current)
      next.set('season', String(number))
      return next
    }, { replace: true })
  }

  const episodeTitle = (each: TvEpisodeListItem) => {
    const number = each.endNumber != null && each.endNumber !== each.number ? `${each.number}-${each.endNumber}` : String(each.number ?? 0)
    return each.title ? `${number}. ${each.title}` : t('show.episode', { number })
  }

  const openOptions = (index: number, anchor: Anchor) => {
    const each = episodes[index]
    openSheet({
      id: 'episode',
      title: [episodeCode(each.seasonNumber, each.number, each.endNumber), each.title].filter(Boolean).join(' · '),
      options: [
        { id: 'play-only', label: t('show.episode.play-only') },
        { id: 'details', label: t('show.episode.details') },
      ],
    }, (option) => {
      if (option === 'play-only') {
        onPlayFrom(index, true)
      } else {
        navigate(`${generatePath(routes.EPISODE, { id: each.tvEpisodeId })}?from=show`)
      }
    }, anchor)
  }

  const seasonId = show.seasons?.find((each) => each.number === season.number)?.tvSeasonId
  const seasonArtwork = onSeasonArtwork && seasonId && (
    <Button
      intent="ghost"
      size="sm"
      data-testid="show-page-season-artwork"
      aria-label={artworkWords('artwork.change-season', { season: seasonLabel(season) })}
      onClick={(event) => onSeasonArtwork(seasonId, `${show.title} · ${seasonLabel(season)}`, event)}
      className="shrink-0"
    >
      <Icon icon={ImageIcon} />
      <span aria-hidden="true" className="max-md:hidden">{artworkWords('artwork.change-season', { season: seasonLabel(season) })}</span>
    </Button>
  )

  const choice = seasons.length > 1
    ? (
      <Tabs value={String(season.number)} onValueChange={(value) => pickSeason(String(value))} className="min-w-0">
        <div className="-m-2xs min-w-0 overflow-x-auto p-2xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <TabsList data-testid="show-page-seasons" aria-label={t('show.seasons.label')} className="gap-0 bg-glass-strong p-[calc(var(--cb-space-2xs)/2)] [&>[data-slot=tabs-indicator]]:bg-text/14">
            {seasons.map((each) => (
              <TabsTrigger key={each.number} value={String(each.number)} data-season={each.number} className="py-2xs font-text type-body-s leading-[1.25] font-semibold text-text-body hover:text-text data-active:text-text">
                {seasonLabel(each)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
    )
    : <h2 data-testid="show-page-season-heading" className={`m-0 font-semibold text-text ${sansTitle}`}>{seasonLabel(season)}</h2>

  const header = seasonArtwork ? <div className="flex min-w-0 items-center gap-xs">{choice}{seasonArtwork}</div> : choice

  return (
    <section className="flex flex-col gap-s">
      <Shelf title={seasonLabel(season)} shape="landscape" shelfId="episodes" header={header}>
        {season.indices.map((index) => {
          const each = episodes[index]
          const progress = each.progress?.progress
          return (
            <div key={each.tvEpisodeId} onFocus={() => setSelected((was) => ({ ...was, [season.number]: index }))} onPointerEnter={() => setSelected((was) => ({ ...was, [season.number]: index }))}>
              <PosterCard
                shape="landscape"
                cardKey={`episode:${each.tvEpisodeId}`}
                title={episodeTitle(each)}
                subtitle={joinFacts([airDate(each.airDate), duration(each.runtimeSeconds ?? each.videos?.[0]?.durationSeconds)]) || undefined}
                art={tvArtworkUrl('episode', each.tvEpisodeId, 'still', 'small_nocrop')}
                progress={progress ?? undefined}
                watched={isFinished(each)}
                badge={primary?.kind === 'up-next' && primary.index === index ? t('show.up-next') : undefined}
                paletteKey={show.title}
                onClick={() => onPlayFrom(index, false)}
                onOptions={(event) => openOptions(index, event)}
              />
            </div>
          )
        })}
      </Shelf>
      <div data-testid="show-page-episode-detail" aria-live="polite" className="flex min-h-[calc(3*1.5em+4.5rem)] flex-col">
        {episode && (
          <>
            <Eyebrow>{episodeCode(episode.seasonNumber, episode.number, episode.endNumber)}</Eyebrow>
            <h3 className="m-0 max-w-[75ch] font-display type-title font-normal text-text">{episode.title || t('show.episode', { number: episode.number ?? 0 })}</h3>
            <Body lines={3} gap="mt-xs">{episode.overview}</Body>
          </>
        )}
      </div>
    </section>
  )
}

const ShowView = ({ show }: { show: TvShowDetail }) => {
  const t = useStrings(strings)
  const detail = useStrings(detailStrings)
  const artworkWords = useStrings(artworkStrings)
  const loadError = useLoadError()
  const play = usePlay()
  const canChangeArtwork = useHasCapability('CinemaArtwork.Update')
  const artwork = useArtworkPicker()
  const { data, error, isLoading, isFetching, refetch } = useGetShowEpisodesQuery({ id: show.tvShowId, take: ALL_EPISODES, orderBy: 'number', order: 'ASC' })

  const episodes = useMemo(() => data?.[0] ?? [], [data])
  const seasons = useMemo(() => seasonsOf(episodes, show), [episodes, show])
  const primary = useMemo(() => primaryEpisode(episodes), [episodes])

  const playFrom = useCallback((index: number, only: boolean) => {
    void play.episodeRun({ showId: show.tvShowId, showTitle: show.title, fromEpisodeId: episodes[index].tvEpisodeId, only, episodes })
  }, [play, episodes, show])

  const count = (n: number | undefined, one: string, many: string) => (n == null ? null : n === 1 ? t(one) : t(many, { count: n }))
  const facts = joinFacts([
    show.year,
    show.network,
    count(show.seasonCount ?? seasons.length, 'show.seasons.one', 'show.seasons'),
    count(show.episodeCount, 'show.episodes.one', 'show.episodes'),
    show.contentRating,
  ])

  const primaryLabel = () => {
    if (!primary) {
      return detail('detail.play')
    }
    const each = episodes[primary.index]
    const code = episodeCode(each.seasonNumber, each.number, each.endNumber)
    return t(`show.play.${primary.kind}`, { code })
  }

  const episodesError = error && !isLoading ? loadError(error, t('show.episodes.what')) : null

  return (
    <div data-testid="show-page" data-show-id={show.tvShowId} className={detailPage}>
      <DetailBackdrop art={showArt(show, 'backdrop', 'large_nocrop')} paletteKey={show.title} />
      <DetailHead frame="poster" art={<ArtFrame art={showArt(show, 'poster', 'medium_nocrop')} frame="poster" title={show.title} />}>
        <Title data-testid="show-page-title">{show.title}</Title>
        <Facts data-testid="show-page-facts">{facts}</Facts>
        <Body lines={3} gap="mt-m">{show.overview}</Body>
        {!!show.genres?.length && <GenreTags names={show.genres.map((genre) => genre.name)} className="mt-m" />}
        <Actions>
          <Button
            intent="primary"
            size="md"
            data-testid="show-page-play"
            data-action={primary?.kind}
            disabled={!primary}
            onClick={() => { if (primary) playFrom(primary.index, false) }}
          >
            {primaryLabel()}
          </Button>
          {canChangeArtwork && (
            <Button intent="ghost" size="md" data-testid="show-page-artwork" onClick={(event) => artwork.open({ ownerType: 'show', id: show.tvShowId }, show.title, event)}>
              <Icon icon={ImageIcon} />
              {artworkWords('artwork.change')}
            </Button>
          )}
        </Actions>
      </DetailHead>

      {isLoading && <Shelf title={t('show.episodes.title')} shape="landscape" shelfId="episodes" loading />}
      {episodesError && (
        <section className="flex flex-col items-start gap-xs" data-testid="show-page-episodes-error">
          <h2 className={`m-0 font-semibold text-text ${sansTitle}`}>{t('show.episodes.failed')}</h2>
          <p className="m-0 type-body text-text-soft">{episodesError.message}</p>
          <Button intent="primary" size="md" className="mt-xs" disabled={isFetching} onClick={() => { void refetch() }} data-testid="show-page-episodes-retry">
            {t('show.retry')}
          </Button>
        </section>
      )}
      {!isLoading && !error && !seasons.length && (
        <StateView kind="empty" title={t('show.no-episodes.title')} message={t('show.no-episodes.message')} />
      )}
      {!!seasons.length && (
        <Episodes
          show={show}
          episodes={episodes}
          seasons={seasons}
          primary={primary}
          onPlayFrom={playFrom}
          onSeasonArtwork={canChangeArtwork ? (id, title, anchor) => artwork.open({ ownerType: 'season', id }, title, anchor) : undefined}
        />
      )}

      {!!show.extras?.length && (
        <Shelf title={detail('detail.extras')} shape="landscape" shelfId="extras">
          {show.extras.map((extra) => (
            <PosterCard
              key={extra.videoId}
              shape="landscape"
              cardKey={`extra:${extra.videoId}`}
              title={extra.extraTitle || extra.fileName}
              subtitle={joinFacts([extraKind(extra.extraType), duration(extra.video?.durationSeconds)]) || undefined}
              paletteKey={show.title}
              onClick={() => { void play.extra(extra, { ofShow: true }) }}
            />
          ))}
        </Shelf>
      )}

      <ArtworkCredit artwork={show.artwork} kinds={['poster', 'backdrop']} />
      {artwork.picker}
    </div>
  )
}

// A show, opened from TV or Watch Now: `routes.SHOW`, `:id`. `?season=N` opens a season; `?play=1` plays the smart button.
const Show = () => {
  const t = useStrings(strings)
  const { id = '' } = useParams()
  const loadError = useLoadError()
  const play = usePlay()
  const { data: show, error, isLoading, isFetching, refetch } = useGetShowQuery({ id })
  const episodes = useGetShowEpisodesQuery({ id, take: ALL_EPISODES, orderBy: 'number', order: 'ASC' }, { skip: !show })

  let arrival: Arrival = null
  if (error && !isFetching) {
    arrival = failureOf(error, 'no-show', () => { void refetch() })
  } else if (show && !isFetching && episodes.error && !episodes.isFetching) {
    arrival = { failure: 'no-episodes', retry: () => { void episodes.refetch() } }
  } else if (show && !isFetching && episodes.data && !episodes.isFetching) {
    const list = episodes.data[0]
    const primary = primaryEpisode(list)
    arrival = primary
      ? { play: () => { void play.episodeRun({ showId: show.tvShowId, showTitle: show.title, fromEpisodeId: list[primary.index].tvEpisodeId, episodes: list }) } }
      : { failure: 'nothing-to-play' }
  }
  usePlayOnArrival(arrival)

  const content = () => {
    if (isLoading) {
      return <StateView kind="loading" />
    }

    if (!show || error) {
      const e = loadError(error, t('show.what'), { detail: true })
      return <div className={gutter}><StateView kind="error" {...e} onRetry={e.retry ? refetch : undefined} /></div>
    }

    return <ShowView key={show.tvShowId} show={show} />
  }

  return <Entrance ready={!isLoading} resetKey={id}>{content()}</Entrance>
}

export default Show
