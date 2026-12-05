import { memo } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '@cardinalapps/branding/skeleton'

import { useStrings } from '../../../../hooks/useStrings'
import { useArtistImage } from '../../../../components/interaction/MusicArtist/useArtistImage'

import strings from '../i18n'

export type ArtistTileProps = {
  // The artist's `musicArtistId`, for tests and keys.
  artistId?: string,
  name: string,
  // The artist's route. The whole tile opens it.
  to?: string,
  numReleases?: number,
  numTracks?: number,
  // An artist image. Kiosk mode shows a demo image in its place.
  image?: string | null,
  className?: string,
  'data-testid'?: string,
}

/*
  An artist: the name, and how many releases and tracks the library holds. The whole tile is one
  link, with the brand's hover and focus. It fills its parent's width, so it is a row in a list and
  a cell in a grid alike.
*/
const ArtistTileView = ({ artistId, name, to, numReleases, numTracks, image, className, 'data-testid': testId = 'artist-tile' }: ArtistTileProps) => {
  const t = useStrings(strings)
  const src = useArtistImage(image)
  const counts = [
    numReleases ? t(numReleases === 1 ? 'music-kit.releases.one' : 'music-kit.releases.other', { num: numReleases }) : null,
    numTracks ? t(numTracks === 1 ? 'music-kit.tracks.one' : 'music-kit.tracks.other', { num: numTracks }) : null,
  ].filter(Boolean).join(' · ')

  const body = (
    <>
      {src && <img src={src} alt="" loading="lazy" decoding="async" draggable={false} className="size-[2.5rem] shrink-0 rounded-circle object-cover" />}
      <span className="flex min-w-0 flex-col">
        <span title={name} className="truncate type-body text-text">{name}</span>
        {counts && <span className="truncate type-body-s tabular-nums text-text-soft">{counts}</span>}
      </span>
    </>
  )

  const classes = [
    'flex min-h-[3.5rem] min-w-0 items-center gap-s px-xs py-2xs text-inherit no-underline',
    'transition-colors duration-fast ease-standard hover:bg-surface-hover motion-reduce:transition-none',
    'outline-none focus-visible:bg-surface-hover focus-visible:outline-solid focus-visible:outline-(length:--cb-interaction-focus-width) focus-visible:outline-offset-[calc(var(--cb-interaction-focus-width)*-1)] focus-visible:outline-(color:--cb-interaction-focus-outline)',
    className ?? '',
  ].join(' ')

  return to !== undefined
    ? <Link to={to} data-slot="artist-tile" data-testid={testId} data-artist-id={artistId} className={classes}>{body}</Link>
    : <div data-slot="artist-tile" data-testid={testId} data-artist-id={artistId} className={classes}>{body}</div>
}

export const ArtistTile = memo(ArtistTileView)

// A tile's place while its list loads.
export const ArtistTileSkeleton = ({ className }: { className?: string }) => (
  <span data-slot="artist-tile-skeleton" aria-hidden="true" className={`flex min-h-[3.5rem] items-center px-xs py-2xs ${className ?? ''}`}>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="block type-body"><Skeleton className="inline-block h-[0.75em] w-1/2 align-middle" /></span>
      <span className="block type-body-s"><Skeleton className="inline-block h-[0.75em] w-1/3 align-middle" /></span>
    </span>
  </span>
)
