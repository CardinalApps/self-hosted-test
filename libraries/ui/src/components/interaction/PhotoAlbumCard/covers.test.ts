import { describe, expect, it } from 'vitest'

import type { PhotoAlbumSampleThumbnail } from '../../../store/apis/photoAlbums'
import { MAX_COVERS, pickAlbumCovers } from './covers'

const thumb = (photoId: number, size: string): PhotoAlbumSampleThumbnail => ({
  id: photoId * 100 + size.length,
  thumbnailId: `thumb-${photoId}-${size}`,
  relativeSrc: `/photo_thumbnails/${photoId}-${size}.jpg`,
  size,
  format: 'jpeg',
  width: 240,
  height: 160,
  bytes: 1024,
  photo: { id: photoId, photoId: `uuid-${photoId}` },
})

describe('pickAlbumCovers', () => {
  it('returns nothing for an album with no sampled thumbnails', () => {
    expect(pickAlbumCovers([])).toEqual([])
    expect(pickAlbumCovers(undefined)).toEqual([])
  })

  it('collapses every size of one photo into a single cover', () => {
    const covers = pickAlbumCovers([
      thumb(7, 'small_nocrop'),
      thumb(7, 'medium_nocrop'),
    ])

    expect(covers).toEqual([{ photoId: 7, size: 'small_nocrop' }])
  })

  it('keeps the server order, so the featured photo leads', () => {
    const covers = pickAlbumCovers([
      thumb(9, 'small_nocrop'),
      thumb(3, 'small_nocrop'),
      thumb(5, 'small_nocrop'),
    ])

    expect(covers.map(({ photoId }) => photoId)).toEqual([9, 3, 5])
  })

  it('prefers the requested size and falls back to what the photo has', () => {
    const covers = pickAlbumCovers([
      thumb(1, 'small_nocrop'),
      thumb(1, 'medium_nocrop'),
      thumb(2, 'small_nocrop'),
    ], 'medium_nocrop')

    expect(covers).toEqual([
      { photoId: 1, size: 'medium_nocrop' },
      { photoId: 2, size: 'small_nocrop' },
    ])
  })

  it('caps the number of covers at the pile size', () => {
    const covers = pickAlbumCovers(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((photoId) => thumb(photoId, 'small_nocrop')),
    )

    expect(covers).toHaveLength(MAX_COVERS)
    expect(covers.map(({ photoId }) => photoId)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('skips rows with no photo relation or no size', () => {
    const orphan = { ...thumb(4, 'small_nocrop'), photo: undefined }
    const sizeless = { ...thumb(5, 'small_nocrop'), size: '' }

    const covers = pickAlbumCovers([
      orphan as unknown as PhotoAlbumSampleThumbnail,
      sizeless,
      thumb(6, 'small_nocrop'),
    ])

    expect(covers).toEqual([{ photoId: 6, size: 'small_nocrop' }])
  })
})
