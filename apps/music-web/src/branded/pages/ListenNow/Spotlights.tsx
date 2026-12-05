import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, PlayIcon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { PlayToggle, TrackRating } from '@cardinalapps/ui/media/music'
import { cardFocus, focusRing } from '@cardinalapps/ui/shell/Layout'
import { VinylRecordIcon } from '@cardinalapps/ui/shell/Glyphs'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { useTrackPlayback } from '@cardinalapps/ui/src/components/interaction/MusicTrack/useTrackPlayback'

import { useArtistSpotlight, useReleaseSpotlight, useTrackSpotlight } from '../../../pages/ListenNow/items/useSpotlights'
import { formatShortDate } from '../../../utils/date'
import { DnaIcon, SparkleIcon } from './glyphs'
import { MixButton } from './MixButton'
import { shelfLabel } from './shelf'
import { reasonSentence, statsLine } from './spotlight'
import strings from './i18n'

type Cover = { src: string, color: string | null } | undefined

const titleLink = `text-inherit no-underline hover:underline ${focusRing}`

// The pick's artwork, opening its page. Until the cover comes, a skeleton; without one, a record.
const Artwork = ({ cover, to, className }: { cover: Cover, to?: string, className: string }) => {
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const src = cover?.src
  const face = (
    <span className={`@container relative block aspect-media-square overflow-hidden bg-surface-hover ${cardFocus}`}>
      {!src && <Skeleton className="absolute inset-0 block size-full" />}
      {src && failed === src && (
        <span className="absolute inset-0 grid place-items-center text-[28cqi] text-text-soft/60"><Icon icon={VinylRecordIcon} /></span>
      )}
      {src && failed !== src && (
        <img
          src={src}
          alt=""
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-slow ease-standard motion-reduce:transition-none ${loaded === src ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </span>
  )

  return to
    ? <Link to={to} tabIndex={-1} aria-hidden="true" className={`group block shrink-0 outline-none ${className}`}>{face}</Link>
    : <span className={`block shrink-0 ${className}`}>{face}</span>
}

type PickProps = {
  testId: string,
  kicker: string,
  title: string,
  to?: string,
  cover: Cover,
  reason: string,
  // A line under the title: a track's artist and release.
  byline?: string,
  stats?: string,
  actions: ReactNode,
}

const reasonClass = 'm-0 type-body-s text-text-soft'
const statsClass = 'm-0 type-body-s tabular-nums text-text-soft'

// A smaller pick, beside another: the artwork at the side, and the words and actions by it.
const Pick = ({ testId, kicker, title, to, cover, reason, byline, stats, actions }: PickProps) => {
  const headingId = useId()

  return (
    <section data-testid={testId} aria-labelledby={headingId} className="flex min-w-0 items-start gap-s md:gap-m">
      <Artwork cover={cover} to={to} className="w-[6.5rem] sm:w-[8rem] lg:w-[9rem]" />
      <div className="flex min-w-0 flex-1 flex-col gap-2xs">
        <h2 id={headingId} className={shelfLabel}>{kicker}</h2>
        <h3 className="m-0 min-w-0 truncate type-title text-text" title={title}>
          {to ? <Link to={to} className={titleLink} data-testid={`${testId}-title`}>{title}</Link> : title}
        </h3>
        {byline && <p className="m-0 min-w-0 truncate type-body-s text-text" title={byline}>{byline}</p>}
        <p className={reasonClass}>{reason}</p>
        {stats && <p className={statsClass}>{stats}</p>}
        <div className="mt-xs flex min-w-0 flex-wrap items-center gap-xs">{actions}</div>
      </div>
    </section>
  )
}

const PickSkeleton = ({ lead }: { lead?: boolean }) => (
  <div aria-hidden="true" className={lead ? 'grid gap-m md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-end lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]' : 'flex items-start gap-s md:gap-m'}>
    <Skeleton className={`block aspect-media-square ${lead ? 'w-3/5 max-w-[22rem] md:w-full' : 'w-[6.5rem] shrink-0 sm:w-[8rem] lg:w-[9rem]'}`} />
    <div className="flex min-w-0 flex-1 flex-col gap-xs">
      <Skeleton className="block h-[0.75em] w-1/3 type-label" />
      <Skeleton className={`block h-[1em] w-2/3 ${lead ? 'type-heading' : 'type-title'}`} />
      <Skeleton className="block h-[0.75em] w-1/2 type-body-s" />
    </div>
  </div>
)

export { PickSkeleton }

const EmptyPick = ({ testId, title, message }: { testId: string, title: string, message: string }) => (
  <section data-testid={testId} data-empty="true" className="flex min-w-0 flex-col gap-2xs">
    <h2 className={shelfLabel}>{title}</h2>
    <p className="m-0 type-body text-text-soft">{message}</p>
  </section>
)

export type ArtistSpotlightData = ReturnType<typeof useArtistSpotlight>

/*
  The lead: today's first artist pick, large. Its cover, its name, why it was picked, a line of
  numbers, and the page's one primary action: the Spotlight mix of that artist.
*/
export const ArtistSpotlightLead = ({ data }: { data: ArtistSpotlightData }) => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const { lang } = useAppSelector(settingsSelectors.current)
  const headingId = useId()
  const { isLoading, spotlight, cover, stats } = data
  const name = t('listen-now.artist-spotlight')

  if (isLoading) {
    return <PickSkeleton lead />
  }

  if (!spotlight) {
    return <EmptyPick testId="artist-spotlight" title={name} message={t('listen-now.artist-spotlight.empty')} />
  }

  const to = appUrl('artist', { params: { ':id': spotlight.musicArtistId } })

  return (
    <section
      data-testid="artist-spotlight"
      aria-labelledby={headingId}
      className="grid gap-m md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-end lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
    >
      <Artwork cover={cover} to={to} className="w-3/5 max-w-[22rem] md:w-full" />
      <div className="flex min-w-0 flex-col gap-xs">
        <h2 id={headingId} className={shelfLabel}>{t('listen-now.kicker-dated', { title: name, num: 1, date: formatShortDate(new Date(), lang) })}</h2>
        <h3 className="m-0 min-w-0 type-heading text-balance text-text">
          <Link to={to} className={titleLink} data-testid="artist-spotlight-title">{spotlight.name}</Link>
        </h3>
        <p className="m-0 type-body text-text-soft">{reasonSentence(t, 'artist', spotlight.reason)}</p>
        {!!stats.length && <p className={statsClass}>{statsLine(t, stats)}</p>}
        <div className="mt-s flex flex-wrap items-center gap-xs">
          <MixButton
            primary
            type={spotlight.queueType}
            buttonId="artist-spotlight"
            seedType="music_artist"
            seedId={spotlight.musicArtistId}
            icon={SparkleIcon}
            label={t('listen-now.spotlight')}
            data-testid="artist-spotlight-mix"
          />
          <MixButton
            type="house_mix"
            seedType="music_artist"
            seedId={spotlight.musicArtistId}
            icon={DnaIcon}
            label={t('listen-now.house-mix')}
            data-testid="artist-spotlight-house-mix"
          />
        </div>
      </div>
    </section>
  )
}

// Release Spotlight #1 or #2: the release, why, its tracks and plays, and its two mixes.
export const ReleaseSpotlight = ({ position }: { position: number }) => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const { isLoading, spotlight, cover, stats } = useReleaseSpotlight(position)
  const name = t('listen-now.release-spotlight')
  const testId = `release-spotlight-${position + 1}`

  if (isLoading) {
    return <PickSkeleton />
  }

  if (!spotlight) {
    return <EmptyPick testId={testId} title={name} message={t(position ? 'listen-now.spotlight.empty-sequence' : 'listen-now.release-spotlight.empty')} />
  }

  return (
    <Pick
      testId={testId}
      kicker={t('listen-now.kicker', { title: name, num: position + 1 })}
      title={spotlight.title}
      to={appUrl('release', { params: { ':id': spotlight.musicReleaseId } })}
      cover={cover}
      reason={reasonSentence(t, 'release', spotlight.reason)}
      stats={stats.length ? statsLine(t, stats) : undefined}
      actions={(
        <>
          <MixButton
            size="sm"
            type={spotlight.queueType}
            buttonId="release-spotlight"
            seedType="music_release"
            seedId={spotlight.musicReleaseId}
            icon={SparkleIcon}
            label={t('listen-now.spotlight')}
            data-testid={`${testId}-mix`}
          />
          <MixButton
            size="sm"
            type="house_mix"
            seedType="music_release"
            seedId={spotlight.musicReleaseId}
            icon={DnaIcon}
            label={t('listen-now.house-mix')}
            data-testid={`${testId}-house-mix`}
          />
        </>
      )}
    />
  )
}

const reveal = 'group-hover/play:opacity-100 group-has-[button:focus-visible]/play:opacity-100'
const conceal = 'group-hover/play:opacity-0 group-has-[button:focus-visible]/play:opacity-0'

// The track's own play and pause, in a ring, and its rating beside it.
const TrackPlay = ({ trackId, title, rating, testId }: { trackId: string, title: string, rating: number | null, testId: string }) => {
  const playback = useTrackPlayback({ idToPlay: trackId })

  return (
    <>
      <span className="group/play grid size-[2.5rem] place-items-center rounded-circle border-solid border-(length:--cb-rule-row) border-rule hover:bg-surface-hover">
        <PlayToggle
          playback={playback}
          title={title}
          rest={<Icon icon={PlayIcon} />}
          reveal={reveal}
          conceal={conceal}
          className="size-full rounded-circle"
          data-testid={`${testId}-play`}
        />
      </span>
      <TrackRating trackId={trackId} title={title} rating={rating} />
    </>
  )
}

// Track Spotlight #1 or #2: the track on its release's cover, why, and the track itself to play.
export const TrackSpotlight = ({ position }: { position: number }) => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const { isLoading, spotlight, cover, rating } = useTrackSpotlight(position)
  const name = t('listen-now.track-spotlight')
  const testId = `track-spotlight-${position + 1}`

  if (isLoading) {
    return <PickSkeleton />
  }

  if (!spotlight) {
    return <EmptyPick testId={testId} title={name} message={t(position ? 'listen-now.spotlight.empty-sequence' : 'listen-now.track-spotlight.empty')} />
  }

  return (
    <Pick
      testId={testId}
      kicker={t('listen-now.kicker', { title: name, num: position + 1 })}
      title={spotlight.title}
      to={spotlight.musicReleaseId ? appUrl('release', { params: { ':id': spotlight.musicReleaseId } }) : undefined}
      cover={cover}
      reason={reasonSentence(t, 'track', spotlight.reason)}
      byline={[spotlight.artistName, spotlight.releaseTitle].filter(Boolean).join(' · ') || undefined}
      actions={<TrackPlay trackId={spotlight.musicTrackId} title={spotlight.title} rating={rating} testId={testId} />}
    />
  )
}
