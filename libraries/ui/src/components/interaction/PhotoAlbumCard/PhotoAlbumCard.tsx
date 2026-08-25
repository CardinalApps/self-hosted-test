import { useContext, useMemo } from 'react'
import { useSelector } from 'react-redux'
import clsx from 'clsx'

import { RouterContext } from '../../../context/router'
import { settingsSelectors } from '../../../store/slices/settings'
import { usePhotoThumbnails } from '../../../hooks/usePhotoThumbnails'
import { formatBytes, formatWithCommas } from '../../../lib/formatting/number'
import type { PhotoAlbumSampleThumbnail } from '../../../store/apis/photoAlbums'

import { MAX_COVERS, pickAlbumCovers } from './covers'
import { layoutScatter } from './scatter'

import i18n from './i18n'

import './PhotoAlbumCard.css'

export type PhotoAlbumCardProps = {
  className?: string,
  name: string,
  /** The album's UUID, used as the seed so its pile is the same every render. */
  photoAlbumId?: string,
  /** Where clicking the card goes. Without it the card is inert. */
  albumLink?: string,
  numEntries?: number,
  /** The album's photos' total size on disk, in bytes. */
  sizeInBytes?: number,
  /** Sampled thumbnails from the album list endpoint, featured photo first. */
  thumbnails?: PhotoAlbumSampleThumbnail[],
  /** Ready-made image URLs, for stories and tests. Wins over `thumbnails`. */
  overrideCovers?: string[],
  /** People recognised in the album's photos. */
  peopleNames?: string[],
  thumbnailSize?: string,
  'data-testid'?: string,
}

/**
 * One photo album, drawn as a handful of its photos laid out on a table.
 *
 * Tile placement comes from `scatter.ts` and is seeded off the album, so the
 * pile is stable across renders and reloads. The layout is computed from how
 * many photos were sampled rather than how many thumbnails have loaded, so
 * nothing shifts around as the images arrive.
 */
const PhotoAlbumCard = ({
  className,
  name,
  photoAlbumId,
  albumLink,
  numEntries = 0,
  sizeInBytes = 0,
  thumbnails = [],
  overrideCovers,
  peopleNames = [],
  thumbnailSize = 'small_nocrop',
  'data-testid': dataTestId = 'photo-album-card',
}: PhotoAlbumCardProps) => {
  const { Link } = useContext(RouterContext)
  const { lang } = useSelector(settingsSelectors.current)
  const covers = overrideCovers ? [] : pickAlbumCovers(thumbnails, thumbnailSize)
  const loadedSrcs = usePhotoThumbnails(covers, thumbnailSize)
  const coverSrcs = overrideCovers?.slice(0, MAX_COVERS)
    || covers.map(({ photoId }) => loadedSrcs[String(photoId)] || '')

  const seed = photoAlbumId || name
  const tiles = useMemo(() => layoutScatter(coverSrcs.length, seed), [coverSrcs.length, seed])

  const countLabel = numEntries === 1
    ? i18n['photo-album-card.num-photos.singular'][lang]
    : i18n['photo-album-card.num-photos.plural'][lang]

  const inner = (
    <>
      <div
        className="photo-album-card-stage"
        data-cover-count={coverSrcs.length}
        data-testid={`${dataTestId}-covers`}
      >
        {tiles.map((tile, i) => (
          <div
            key={coverSrcs[i] || i}
            className="photo-album-card-tile"
            data-testid={`${dataTestId}-tile`}
            style={{
              width: `${tile.size * 100}%`,
              left: `${tile.x * 100}%`,
              top: `${tile.y * 100}%`,
              transform: `translate(-50%, -50%) rotate(${tile.rotation}deg)`,
              zIndex: tile.z,
            }}
          >
            {!!coverSrcs[i] && (
              <img className="photo-album-card-photo" src={coverSrcs[i]} alt="" loading="lazy" />
            )}
          </div>
        ))}
      </div>
      <div className="photo-album-card-meta">
        <p className="photo-album-card-name" data-testid={`${dataTestId}-name`}>{name}</p>
        <p className="photo-album-card-facts">
          <span data-testid={`${dataTestId}-count`}>
            {countLabel.replace('{count}', formatWithCommas(numEntries))}
          </span>
          {numEntries > 0 && (
            <span data-testid={`${dataTestId}-size`}>{formatBytes(sizeInBytes)}</span>
          )}
        </p>
        {!!peopleNames.length && (
          <p className="photo-album-card-people" data-testid={`${dataTestId}-people`}>
            {peopleNames.join(', ')}
          </p>
        )}
      </div>
    </>
  )

  return (
    <div
      className={clsx('photo-album-card', className, !coverSrcs.length && 'no-covers')}
      data-testid={dataTestId}
    >
      {albumLink && Link
        ? <Link className="photo-album-card-link" to={albumLink}>{inner}</Link>
        : inner
      }
    </div>
  )
}

export default PhotoAlbumCard
