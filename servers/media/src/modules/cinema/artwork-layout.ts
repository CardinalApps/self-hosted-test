import { CinemaArtworkKind, CinemaArtworkOwnerType } from './enums'

/**
 * The kinds each owner can have. Banner and logo are in the enum but are not sourced yet.
 */
export const KindsByOwnerType: Record<CinemaArtworkOwnerType, CinemaArtworkKind[]> = {
  [CinemaArtworkOwnerType.MOVIE]: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP],
  [CinemaArtworkOwnerType.SHOW]: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP],
  [CinemaArtworkOwnerType.SEASON]: [CinemaArtworkKind.POSTER],
  [CinemaArtworkOwnerType.EPISODE]: [CinemaArtworkKind.STILL],
}

/**
 * The kinds the Catalog can supply. Its providers have no episode stills.
 */
export const ProviderKindsByOwnerType: Record<CinemaArtworkOwnerType, CinemaArtworkKind[]> = {
  [CinemaArtworkOwnerType.MOVIE]: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP],
  [CinemaArtworkOwnerType.SHOW]: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP],
  [CinemaArtworkOwnerType.SEASON]: [CinemaArtworkKind.POSTER],
  [CinemaArtworkOwnerType.EPISODE]: [],
}

/*
 * Heights only: a poster is portrait and a backdrop is wide, so pinning a width would crop or
 * letterbox one of them. Nothing is ever enlarged, so a height is a ceiling. The `_nocrop` keys, apart
 * from the backdrop's `large_nocrop`, are the closed ThumbnailSize union the photo and
 * album art thumbnails already use, reused here with cinema heights.
 */
export const SizesByKind: Partial<Record<CinemaArtworkKind, Record<string, [number | null, number | null]>>> = {
  [CinemaArtworkKind.POSTER]: {
    small_nocrop: [null, 240],
    medium_nocrop: [null, 600],
  },
  [CinemaArtworkKind.BACKDROP]: {
    small_nocrop: [null, 270],
    medium_nocrop: [null, 720],
    // What a hero stretches across a whole screen
    large_nocrop: [null, 1440],
  },
  [CinemaArtworkKind.STILL]: {
    small_nocrop: [null, 270],
    medium_nocrop: [null, 720],
  },
}
