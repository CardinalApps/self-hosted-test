import { useContext, useEffect, useMemo, useState } from 'react'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Card from '@cardinalapps/ui/src/components/layout/Card'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import Tabs from '@cardinalapps/ui/src/components/interaction/Tabs'
import Tags from '@cardinalapps/ui/src/components/interaction/Tags'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'

import { RouterContext } from '@cardinalapps/ui/src/context/router'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { CinemaRoutes } from '@cardinalapps/ui/src/lib/net/router'
import { tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetShowEpisodesQuery, useGetShowQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import type { NetworkError } from '@cardinalapps/ui/src/components/layout/AccessError/AccessError'
import type { TvEpisodeListItem } from '@cardinalapps/ui/src/store/types/cinema'

import useEpisodeRunPlayback from '../../hooks/useEpisodeRunPlayback'
import { formatDuration } from '../../utils/duration'

import i18n from './i18n.json'
import './styles.css'

const TOOLBAR_NAME = 'cinema-show-toolbar'
const EPISODES_PER_SEASON = 500

function ShowPage() {
  const t = useStrings(i18n)
  const { useParams } = useContext(RouterContext)
  const params = useParams()
  const showId = params?.id as string
  const [seasonIndex, setSeasonIndex] = useState(0)
  const { data: show, isLoading, error } = useGetShowQuery({ id: showId })
  const playRun = useEpisodeRunPlayback()

  const seasons = useMemo(() => show?.seasons ?? [], [show?.seasons])
  const season = seasons[seasonIndex]

  // A show whose seasons arrive after the first render leaves the tab index pointing at nothing
  useEffect(() => {
    if (seasons.length && seasonIndex > seasons.length - 1) {
      setSeasonIndex(0)
    }
  }, [seasons.length, seasonIndex])

  const { data: episodeData } = useGetShowEpisodesQuery(
    { id: showId, season: season?.number, take: EPISODES_PER_SEASON, orderBy: 'number', order: 'ASC' },
    { skip: !season },
  )
  const episodes: TvEpisodeListItem[] = Array.isArray(episodeData) ? episodeData[0] : []

  const poster = show?.artwork?.some((art) => art.kind === 'poster')
    ? tvArtworkUrl('show', showId, 'poster', 'medium_nocrop')
    : undefined

  const seasonLabel = (number: number, title?: string) => (
    number === 0 ? t('season.specials') : (title || t('season', { number }))
  )

  const episodeLabel = (episode: TvEpisodeListItem) => {
    const range = episode.endNumber && episode.endNumber !== episode.number
      ? `${episode.number}-${episode.endNumber}`
      : `${episode.number}`

    return [`${range}.`, episode.title].filter(Boolean).join(' ')
  }

  return (
    <AppPage
      className="cinema-show-page"
      layout={PAGE_LAYOUT.standard}
      pageTitle={t('title')}
      showMobileTitle={false}
      networkError={error as NetworkError}
      loading={isLoading}
      capabilities={['TVShows.Read']}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          items={[[
            {
              slug: ToolbarItem.BREADCRUMBS,
              render: ToolbarItem.BREADCRUMBS,
              extra: {
                rootLink: CinemaRoutes.tv,
                crumbs: [{ label: show?.title }],
              },
            },
          ]]}
        />
      )}
    >
      {!!show && (
        <div className="show-layout" data-testid="show-detail">
          <div className="show-header">
            <div className="show-poster">
              {poster
                ? <img src={poster} alt="" />
                : <div className="show-poster-placeholder"><Icon fa="fas fa-tv" hoverType={null} /></div>
              }
            </div>

            <div className="show-headline">
              <h2>{show.title}</h2>
              <p className="show-facts">
                {[
                  show.year,
                  show.network,
                  show.seasonCount === 1 ? t('seasons.one') : t('seasons', { count: show.seasonCount }),
                  show.episodeCount === 1 ? t('episodes.one') : t('episodes', { count: show.episodeCount }),
                  show.contentRating,
                ].filter(Boolean).join(' · ')}
              </p>
              {!!show.overview && <p className="show-overview">{show.overview}</p>}
              {!!show.genres?.length && <Tags tags={show.genres.map((genre) => ({ label: genre.name }))} />}
            </div>
          </div>

          {seasons.length > 0 && (
            <Tabs
              labels={seasons.map((item) => seasonLabel(item.number, item.title))}
              initialTab={0}
              onChange={(_label, index) => setSeasonIndex(index)}
            />
          )}

          <Card className="show-episodes" padding="thin">
            <ul>
              {episodes.map((episode) => (
                <li key={episode.tvEpisodeId} className="show-episode" data-testid="episode-row">
                  <div className="show-episode-main">
                    <p className="show-episode-title">{episodeLabel(episode)}</p>
                    <p className="show-episode-facts">
                      {[
                        episode.airDate,
                        episode.runtimeSeconds ? formatDuration(episode.runtimeSeconds) : null,
                      ].filter(Boolean).join(' · ')}
                    </p>
                    {!!episode.progress?.progress && (
                      <span className="show-episode-progress">
                        <span
                          className="bar"
                          style={{ width: `${Math.min(100, Math.round(episode.progress.progress * 100))}%` }}
                        />
                      </span>
                    )}
                  </div>

                  {!!episode.progress?.completed && (
                    <span className="show-episode-watched" title={t('watched')}>
                      <Icon fa="fas fa-check" hoverType={null} />
                    </span>
                  )}

                  <Button
                    title={t('play')}
                    data-testid="episode-play"
                    onClick={() => playRun({ showId, fromEpisodeId: episode.tvEpisodeId, showTitle: show.title, only: true })}
                  >
                    <Icon fa="fas fa-play" hoverType={null} />
                  </Button>

                  <Button
                    title={t('play-from-here')}
                    data-testid="episode-play-from-here"
                    onClick={() => playRun({ showId, fromEpisodeId: episode.tvEpisodeId, showTitle: show.title })}
                  >
                    <Icon fa="fas fa-forward" hoverType={null} />
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </AppPage>
  )
}

export default ShowPage
