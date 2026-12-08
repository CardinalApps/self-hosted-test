import { useState } from 'react'
import type { CSSProperties } from 'react'
import clsx from 'clsx'

import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import SelectContent from '@cardinalapps/ui/src/components/interaction/SelectContent'

import { usePhotoThumbnails } from '@cardinalapps/ui/src/hooks/usePhotoThumbnails'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import type { PhotoAlbumEntryType } from '@cardinalapps/ui/src/store/apis/photoAlbums'

import i18n from './i18n.json'

export const TILE_SIZE = 180
export const TILE_THUMBNAIL_SIZE = 'small_nocrop'

type PhotoAlbumEntryTileProps = {
  entry: PhotoAlbumEntryType,
  selected: boolean,
  /** Keeps every tile's checkbox visible once a selection is under way. */
  selectionMode: boolean,
  /** Selection is keyed by photo, because that is how the album API addresses entries. */
  onToggleSelected: (photoId: number) => void,
  onSetFeatured: (photoId: number) => void,
}

/**
 * One photo in an album, with the two affordances this page owns: a select
 * checkbox, and the star that promotes the photo to the album's cover.
 *
 * Deliberately page-local for now. The all-photos page will want the same
 * tile minus the star, so keep the star's plumbing to the props rather than
 * reaching into album state from in here.
 */
function PhotoAlbumEntryTile({
  entry,
  selected,
  selectionMode,
  onToggleSelected,
  onSetFeatured,
}: PhotoAlbumEntryTileProps) {
  const { lang } = useAppSelector(settingsSelectors.current)
  const [hovered, setHovered] = useState(false)
  const photoId = entry?.photo?.id
  const srcs = usePhotoThumbnails(photoId ? [{ photoId }] : [], TILE_THUMBNAIL_SIZE)
  const src = photoId ? srcs[String(photoId)] : undefined

  return (
    <div
      className={clsx('album-entry-tile', selected && 'selected', entry?.featured && 'featured')}
      style={{ '--tile-size': `${TILE_SIZE}px` } as CSSProperties}
      data-testid="album-entry-tile"
      data-entry-id={entry?.id}
      data-photo-id={photoId}
      data-featured={entry?.featured ? 'true' : 'false'}
      data-selected={selected ? 'true' : 'false'}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <SelectContent
        className="album-entry-tile-select"
        name={String(photoId)}
        show={hovered || selectionMode || selected}
        selected={selected}
        onSelect={() => photoId && onToggleSelected(photoId)}
        onDeselect={() => photoId && onToggleSelected(photoId)}
      >
        {src
          ? <img className="album-entry-tile-photo" src={src} alt="" loading="lazy" />
          : <div className="album-entry-tile-photo checkered" />
        }
      </SelectContent>
      <button
        type="button"
        className="album-entry-tile-star"
        title={entry?.featured ? i18n['tile.featured'][lang] : i18n['actions.set-featured'][lang]}
        aria-pressed={!!entry?.featured}
        disabled={!photoId}
        data-testid="album-entry-tile-star"
        onClick={() => photoId && onSetFeatured(photoId)}
      >
        <Icon fa={entry?.featured ? 'fas fa-star' : 'far fa-star'} hoverType={null} />
      </button>
    </div>
  )
}

export default PhotoAlbumEntryTile
