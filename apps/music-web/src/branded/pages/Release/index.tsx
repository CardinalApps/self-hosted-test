import { Fragment, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { ArtworkWash } from '@cardinalapps/ui/media/ArtworkColor'
import { TrackRow, TrackRowSkeleton } from '@cardinalapps/ui/media/music'
import { VinylRecordIcon } from '@cardinalapps/ui/shell/Glyphs'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { Page } from '@cardinalapps/ui/shell/Page'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useCoverColors } from '@cardinalapps/ui/src/hooks/useCoverColors'
import { useReleaseCover } from '@cardinalapps/ui/src/hooks/useReleaseCover'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { countryName } from '@cardinalapps/ui/src/lib/formatting/country'
import { useGetMusicReleaseQuery } from '@cardinalapps/ui/src/store/apis/musicReleases'
import type { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import { discQueue, tracksByDisc } from '../../../pages/Release/releaseDiscs'
import { releaseFacts, runtimeParts } from '../../../pages/Release/releaseMeta'
import { formatShortDate } from '../../../utils/date'
import { BackLink } from '../shared/BackLink'
import { ErrorState } from '../shared/ErrorState'
import { heroTitle } from '../shared/heroTitle'
import strings from './i18n'
import { PlayActions } from './PlayActions'

const cover = 'w-4/5 max-w-[18rem] shrink-0 md:w-[15rem] lg:w-[18rem]'

const Cover = ({ src, title }: { src?: string | null, title: string }) => {
  const t = useStrings(strings)
  const [failed, setFailed] = useState<string | null>(null)

  return (
    <div data-testid="release-cover" className={`@container relative aspect-media-square overflow-hidden bg-surface-hover ${cover}`}>
      {src && failed !== src
        ? <img src={src} alt={t('release.cover', { title })} draggable={false} onError={() => setFailed(src)} className="absolute inset-0 size-full object-cover" />
        : <span className="absolute inset-0 grid place-items-center text-[28cqi] text-text-soft/60"><Icon icon={VinylRecordIcon} /></span>}
    </div>
  )
}

const Loading = () => (
  <div aria-busy="true" data-testid="release-loading" className="flex flex-col gap-l">
    <div className="flex flex-col items-center gap-m md:flex-row md:items-end md:gap-l">
      <Skeleton className={`block aspect-media-square ${cover}`} />
      <div className="flex w-full max-w-[28rem] flex-col items-center gap-xs md:items-start">
        <Skeleton className="block h-[1em] w-3/4 type-display-m" />
        <Skeleton className="block h-[1em] w-1/2 type-body" />
      </div>
    </div>
    <div>{Array.from({ length: 8 }, (_, i) => <TrackRowSkeleton key={i} numbered />)}</div>
  </div>
)

const Release = () => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const loadError = useLoadError()
  const { lang } = useAppSelector(settingsSelectors.current)
  const releaseId = useParams().id as string
  const { data, isLoading, error, refetch } = useGetMusicReleaseQuery({ id: releaseId })

  const hasArtwork = !!data?.thumbnails?.length
  const [coverSrc] = useReleaseCover(hasArtwork ? releaseId : null, 'medium_nocrop')
  const coverColors = useCoverColors(coverSrc, 6)

  const discs = useMemo(() => tracksByDisc(data?.tracks as MusicTrackType[]), [data?.tracks])
  const orderedTracks = useMemo(() => discs.flat(), [discs])
  const facts = useMemo(() => releaseFacts(data as MusicReleaseType), [data])

  if (isLoading) {
    return <Page title="" showTitle={false} data-testid="release-page"><Loading /></Page>
  }

  const back = <BackLink to={appUrl('releases')} label={t('release.back')} data-testid="release-back" />

  if (error || !data) {
    return (
      <Page title={t('release.what')} showTitle={false} data-testid="release-page">
        <ErrorState error={loadError(error, t('release.what'), { detail: true })} onRetry={() => { void refetch() }} way={back} />
      </Page>
    )
  }

  const title = data.title || t('release.untitled')
  const artists = (data.artists ?? []) as { musicArtistId?: string, name?: string }[]
  const runtime = facts.runtimeSeconds ? runtimeParts(facts.runtimeSeconds) : null
  const typeLabel = facts.releaseType ? t.dynamic(`release.type.${facts.releaseType}`, facts.releaseType) : null
  const discCount = discs.filter(Boolean).length

  const summary = [
    typeLabel,
    facts.year ? String(facts.year) : null,
    facts.tracks === 1 ? t('release.count.track') : t('release.count.tracks', { count: facts.tracks }),
    runtime && (runtime.hours
      ? t('release.runtime.hours-minutes', { h: runtime.hours, m: runtime.minutes })
      : t('release.runtime.minutes', { m: runtime.minutes })),
  ].filter(Boolean).join(' · ')

  const quality = facts.quality && (facts.quality.lossless
    ? t('release.facts.quality.lossless', { codec: facts.quality.codec })
    : facts.quality.kbps !== null
      ? t('release.facts.quality.kbps', { codec: facts.quality.codec, kbps: facts.quality.kbps })
      : facts.quality.codec)

  const details: [string, string, string | null][] = [
    ['genres', t('release.facts.genres'), (data.genres ?? []).map((genre) => genre.name).join(', ') || null],
    ['label', t('release.facts.label-name'), facts.label ? String(facts.label) : null],
    ['discs', t('release.facts.discs'), facts.discs > 1 ? String(facts.discs) : null],
    ['quality', t('release.facts.quality'), quality || null],
    ['country', t('release.facts.country'), facts.country ? countryName(String(facts.country), lang) : null],
    ['added', t('release.facts.added'), facts.addedAt ? formatShortDate(facts.addedAt, lang) : null],
  ]

  return (
    <div className="relative isolate" data-testid="release-page" data-release-id={releaseId}>
      <ArtworkWash color={coverColors} />
      <Page title={title} showTitle={false}>
        <div className="-mb-s flex flex-col items-center gap-s md:items-start">{back}</div>
        <header className="flex flex-col items-center gap-m text-center md:flex-row md:items-end md:gap-l md:text-start">
          <Cover src={hasArtwork ? coverSrc : null} title={title} />
          <div className="flex min-w-0 flex-col items-center gap-s md:items-start">
            <div className="flex min-w-0 flex-col gap-2xs">
              <h1 data-testid="page-title" title={title} className={heroTitle(title)}>{title}</h1>
              {artists.length > 0 && (
                <p data-testid="release-artists" className="m-0 type-title text-text-body">
                  {artists.map((artist, index) => (
                    <Fragment key={artist.musicArtistId ?? index}>
                      {index > 0 && ', '}
                      {artist.musicArtistId
                        ? <Link to={appUrl('artist', { params: { ':id': artist.musicArtistId } })} className={`text-inherit no-underline hover:underline ${focusRing}`}>{artist.name}</Link>
                        : artist.name}
                    </Fragment>
                  ))}
                </p>
              )}
              {summary && <p data-testid="release-summary" className="m-0 type-body-s tabular-nums text-text-soft">{summary}</p>}
            </div>
            <PlayActions releaseId={releaseId} title={title} orderedTracks={orderedTracks} />
          </div>
        </header>

        <section aria-label={t('release.tracks.label')} data-testid="release-tracks" className="flex flex-col gap-m">
          {discs.map((disc, discIndex) => (
            <div key={`disc-${discIndex}`} data-testid="release-disc" className="flex flex-col">
              {discCount > 1 && <h2 className="m-0 pb-2xs type-label text-label">{t('release.disc', { num: discIndex + 1 })}</h2>}
              <ol className="m-0 list-none p-0">
                {disc.map((track, trackIndex) => (
                  <li key={track.id}>
                    <TrackRow
                      trackId={track.musicTrackId}
                      title={track.title}
                      number={track.trackNumber}
                      duration={Number(track.duration) || undefined}
                      plays={track.playCount}
                      rating={track.rating}
                      queueIds={discQueue(discs, discIndex, trackIndex)}
                    />
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>

        {details.some(([, , value]) => value) && (
          <dl data-testid="release-details" className="m-0 flex flex-wrap gap-x-l gap-y-s type-body-s">
            {details.filter(([, , value]) => value).map(([key, term, value]) => (
              <div key={key} className="flex min-w-0 flex-col">
                <dt className="text-text-soft">{term}</dt>
                <dd className="m-0 text-text-body">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </Page>
    </div>
  )
}

export default Release
