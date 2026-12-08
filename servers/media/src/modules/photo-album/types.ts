/**
 * What the album-side entry writes report back. `numEntries` is the album's
 * size after the write, so a bulk client does not have to re-read the album.
 */
export type PhotoAlbumEntriesResult = {
  added?: number,
  skipped?: number,
  removed?: number,
  numEntries: number,
}

export type PhotoAlbumAggregate = {
  numEntries: number,
  size: number,
}

/**
 * A thumbnail row sampled for an album card. The photo relation is trimmed
 * down to its two identifiers so that sampling an album does not drag whole
 * photo rows into the response.
 *
 * Declared structurally rather than off the PhotoThumbnail entity, because the
 * album entity reads this file and the entities would otherwise import in a
 * circle.
 */
export type PhotoAlbumSampleThumbnail = {
  id: number,
  createdAt: Date,
  updatedAt: Date,
  deletedAt: Date,
  thumbnailId: string,
  absolutePath: string | null,
  relativeSrc: string | null,
  size: string,
  format: string,
  width: number,
  height: number,
  bytes: number,
  photo: {
    id: number,
    photoId: string,
  },
}
