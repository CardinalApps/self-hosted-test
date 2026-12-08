export const VARIOUS_ARTISTS = 'Various Artists'

/**
 * What one track says about the release it belongs to. `album` is the album tag with any disc marker removed.
 */
export type ReleaseTrackIdentity = {
  album: string
  disc: number
  discTotal: number | null
  year: number | null
  albumArtist: string | null
}

export type ReleaseMatch = 'same-album' | 'disc-subtitle' | null

/*
  A subtitle after the album name: `The Great Cold Distance - B-Sides & Extras`,
  `Mellon Collie and the Infinite Sadness: Dawn to Dusk`.
*/
const MATCH_SUBTITLE_SEPARATOR = /\s+[-–—]\s+|:\s+/

/**
 * Folds case, accents, punctuation and spacing, so `Episode VI:  Return` and `Episode VI-  Return` compare equal.
 */
export function normalizeReleaseTitle(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(' ')
}

/**
 * Splits an album title at its first subtitle separator.
 */
export function splitAlbumSubtitle(album: string): { name: string, subtitle: string | null } {
  const separator = MATCH_SUBTITLE_SEPARATOR.exec(album)

  if (!separator || separator.index === 0) {
    return { name: album, subtitle: null }
  }

  return {
    name: album.slice(0, separator.index),
    subtitle: album.slice(separator.index + separator[0].length).trim() || null,
  }
}

/**
 * Decides whether a track joins a release, given what the release's tracks say. `sameFolder` is true when the release
 * already has tracks in the track's release folder, and false for a sibling folder (`Album/Dawn to Dusk` and
 * `Album/Twilight to Starlight`).
 *
 * - `same-album`: same folder and the same album tag, whatever the track artists say.
 * - `disc-subtitle`: the album tags share a name and differ only by a subtitle, and the disc tags agree on a total of
 *   more than one disc, with each disc carrying one album tag.
 *
 * Both need album artist tags that agree when both tracks have one.
 */
export function matchRelease(track: ReleaseTrackIdentity, releaseTracks: ReleaseTrackIdentity[], sameFolder: boolean): ReleaseMatch {
  if (!releaseTracks.length) {
    return null
  }

  const albumArtist = track.albumArtist?.toLowerCase()
  if (albumArtist && releaseTracks.some((other) => other.albumArtist && other.albumArtist.toLowerCase() !== albumArtist)) {
    return null
  }

  const album = normalizeReleaseTitle(track.album)
  if (sameFolder && releaseTracks.some((other) => normalizeReleaseTitle(other.album) === album)) {
    return 'same-album'
  }

  if (!track.discTotal || track.discTotal < 2) {
    return null
  }

  const name = normalizeReleaseTitle(splitAlbumSubtitle(track.album).name)
  const sharesTheRelease = releaseTracks.every((other) => (
    other.discTotal === track.discTotal
    && normalizeReleaseTitle(splitAlbumSubtitle(other.album).name) === name
    && (!track.year || !other.year || other.year === track.year)
    && (other.disc !== track.disc || normalizeReleaseTitle(other.album) === album)
  ))

  return sharesTheRelease ? 'disc-subtitle' : null
}

/**
 * The release title once a disc with another subtitle joins: the shared name.
 */
export function commonReleaseTitle(releaseTitle: string, album: string): string {
  if (normalizeReleaseTitle(releaseTitle) === normalizeReleaseTitle(album)) {
    return releaseTitle
  }

  return splitAlbumSubtitle(releaseTitle).name
}

/**
 * The artist of a release without an album artist tag: the track artist of more than half of its tracks, otherwise
 * Various Artists.
 */
export function releaseArtistByMajority(trackArtistCounts: Map<string, number>): string {
  const total = [...trackArtistCounts.values()].reduce((sum, count) => sum + count, 0)

  for (const [artist, count] of trackArtistCounts) {
    if (count * 2 > total) {
      return artist
    }
  }

  return VARIOUS_ARTISTS
}
