import type { PhotoAlbumSampleThumbnail } from '../../../store/apis/photoAlbums'

import { MAX_SCATTER_THUMBS } from './scatter'

export const MAX_COVERS = MAX_SCATTER_THUMBS

export type AlbumCover = {
  photoId: number,
  size: string,
}

/**
 * Turns the album list endpoint's sampled thumbnails into the handful of
 * images a card's pile draws.
 *
 * The server samples up to ten photos, featured first, but flattens in *every*
 * thumbnail row of each one — so the array holds one entry per photo per
 * generated size, and the same photo shows up more than once. Collapsing back
 * to one cover per photo, in the order the server gave them, is what keeps the
 * featured photo in the lead tile.
 */
export function pickAlbumCovers(
  thumbnails: PhotoAlbumSampleThumbnail[] = [],
  preferredSize: string = 'small_nocrop',
  max: number = MAX_COVERS,
): AlbumCover[] {
  const byPhoto = new Map<number, string[]>()

  for (const thumbnail of thumbnails) {
    const photoId = thumbnail?.photo?.id

    if (!photoId || !thumbnail?.size) {
      continue
    }

    const sizes = byPhoto.get(photoId) || []
    sizes.push(thumbnail.size)
    byPhoto.set(photoId, sizes)
  }

  return [...byPhoto.entries()]
    .slice(0, max)
    .map(([photoId, sizes]) => ({
      photoId,
      size: sizes.includes(preferredSize) ? preferredSize : sizes[0],
    }))
}
