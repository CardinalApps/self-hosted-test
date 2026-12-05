import { useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowSquareOutIcon, Icon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { ArtworkWash } from '@cardinalapps/ui/media/ArtworkColor'
import { DiskMap } from '@cardinalapps/ui/media/music'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { Page } from '@cardinalapps/ui/shell/Page'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { buildExternalLinks } from '@cardinalapps/ui/src/components/interaction/ExternalLinks/providers'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import { collectionRows, keyStats, listeningRows } from '../../../pages/Artist/artistMeta'
import { discographyTracks } from '../../../pages/Artist/discography'
import { useArtistDiskMap } from '../../../pages/Artist/useArtistDiskMap'
import { useArtistPageData } from '../../../pages/Artist/useArtistPageData'
import { BackLink } from '../shared/BackLink'
import { ErrorState } from '../shared/ErrorState'
import { heroTitle } from '../shared/heroTitle'
import { ArtistTimeline } from './ArtistTimeline'
import { StatsSection } from './ArtistStats'
import { PlayModes } from './PlayModes'
import { useInkRamp } from './useInkRamp'

import { formatShortDate } from '../../../utils/date'
import strings from './i18n'

const Section = ({ title, children, 'data-testid': testId }: { title: string, children: ReactNode, 'data-testid'?: string }) => {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} data-testid={testId} className="flex min-w-0 flex-col gap-s">
      <h2 id={titleId} className="m-0 type-label text-label">{title}</h2>
      {children}
    </section>
  )
}

/*
  An artist: the name, what the library holds of them and the ways to play it, then the
  discography as a timeline, and beside it (below it on a phone) the artist's files as a disk map,
  the collection's figures and the listener's own. With glass on, the covers' colour washes faintly
  behind the top of the page.
*/
const Artist = () => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const loadError = useLoadError()
  const { id: artistId = '' } = useParams()
  const { lang } = useAppSelector(settingsSelectors.current)
  const {
    data,
    isLoading,
    error,
    isLoadingTracks,
    releasesError,
    discography,
    releaseCovers,
    coverColors,
    refetch,
  } = useArtistPageData(artistId)
  const diskMap = useArtistDiskMap({ files: data?.summary?.files, discography, releaseCovers, lang })
  const { ramp, top, probe } = useInkRamp()
  const [activeRelease, setActiveRelease] = useState<string | null>(null)

  // One step of the ramp per band, in the order the bands appear, so neighbours differ; the band of
  // the release pointed at in the timeline takes the ramp's top step.
  const bandIds = useMemo(() => [...new Set(diskMap.blocks.map((block) => block.groupId))], [diskMap.blocks])
  const palette = useMemo(() => (ramp.length
    ? bandIds.map((id, index) => (id === activeRelease && top ? top : ramp[index % ramp.length]))
    : []), [bandIds, ramp, top, activeRelease])
  const tracks = useMemo(() => discographyTracks(discography), [discography])

  const failure = error ?? releasesError
  if (failure && !data) {
    return (
      <Page title={t('artist.what')} showTitle={false} data-testid="artist-page">
        <ErrorState
          error={loadError(failure, t('artist.what'), { detail: true })}
          onRetry={() => { void refetch() }}
          way={<BackLink to={appUrl('artists')} label={t('artist.back')} data-testid="artist-back" />}
        />
      </Page>
    )
  }

  const summary = data?.summary
  const name = data?.name || (isLoading ? '' : t('artist.untitled'))
  const stats = keyStats(summary, t).map((stat) => stat.label).join(' · ')
  const musicbrainz = buildExternalLinks({ musicbrainzArtistId: summary?.musicbrainzArtistId })[0]

  return (
    <div className="relative isolate" data-testid="artist-page">
      <ArtworkWash color={coverColors} />
      {probe}
      <Page title={name} showTitle={false}>
        <header className="flex flex-col gap-s" data-testid="artist-hero">
          <BackLink to={appUrl('artists')} label={t('artist.back')} data-testid="artist-back" />
          {name
            ? <h1 data-testid="page-title" title={name} className={heroTitle(name)}>{name}</h1>
            : <Skeleton className="block h-[1.2em] w-1/2 type-heading md:type-display-m" />}
          {isLoading
            ? <Skeleton className="block h-[1em] w-2/3 max-w-[28rem] type-body" />
            : stats && <p data-testid="artist-key-stats" className="m-0 type-body tabular-nums text-text-soft">{stats}</p>}
          <div className="pt-2xs">
            <PlayModes artistId={artistId} name={name} discography={discography} />
          </div>
        </header>

        <div className="grid gap-xl pt-m lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <Section title={t('artist.section.discography')} data-testid="artist-discography">
            <ArtistTimeline discography={discography} loading={isLoading} tracksPending={isLoadingTracks} onActive={setActiveRelease} />
          </Section>

          <div className="flex min-w-0 flex-col gap-xl">
            {bandIds.length > 1 && (
              <Section title={t('artist.section.disk')} data-testid="artist-disk">
                <DiskMap
                  blocks={diskMap.blocks}
                  palette={palette}
                  activeGroupId={activeRelease ?? undefined}
                  loading={isLoading}
                  groupLinks={diskMap.groupLinks}
                  groupImages={diskMap.groupImages}
                  className="aspect-[2/1] lg:aspect-[4/3]"
                />
              </Section>
            )}

            <StatsSection
              title={t('music-artist.meta.collection')}
              rows={collectionRows(data, t, lang)}
              loading={isLoading}
              data-testid="artist-collection"
            />

            <StatsSection
              title={t('music-artist.meta.listening')}
              rows={listeningRows(data, tracks, t, (value) => (value ? formatShortDate(value, lang) : null))}
              loading={isLoading}
              data-testid="artist-listening"
            />

            {musicbrainz && (
              <a
                href={musicbrainz.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('artist.musicbrainz.label', { name })}
                data-testid="artist-musicbrainz"
                className={`inline-flex w-fit items-center gap-2xs type-body-s text-text-soft no-underline hover:text-text hover:underline ${focusRing}`}
              >
                {t('artist.musicbrainz')}
                <Icon icon={ArrowSquareOutIcon} />
              </a>
            )}
          </div>
        </div>
      </Page>
    </div>
  )
}

export default Artist
