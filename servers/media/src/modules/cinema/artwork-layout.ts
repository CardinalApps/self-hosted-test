import { CinemaArtworkKind, CinemaArtworkOwnerType } from './enums'
import { ThumbnailFormat } from '../thumbnail/types'

/**
 * The kinds each owner can have from files on disk.
 */
export const KindsByOwnerType: Record<CinemaArtworkOwnerType, CinemaArtworkKind[]> = {
  [CinemaArtworkOwnerType.MOVIE]: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP, CinemaArtworkKind.LOGO, CinemaArtworkKind.CLEARART],
  [CinemaArtworkOwnerType.SHOW]: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP, CinemaArtworkKind.LOGO, CinemaArtworkKind.CLEARART],
  [CinemaArtworkOwnerType.SEASON]: [CinemaArtworkKind.POSTER],
  [CinemaArtworkOwnerType.EPISODE]: [CinemaArtworkKind.STILL],
}

/**
 * The kinds the Catalog can supply. Its providers have no episode stills.
 */
export const ProviderKindsByOwnerType: Record<CinemaArtworkOwnerType, CinemaArtworkKind[]> = {
  [CinemaArtworkOwnerType.MOVIE]: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP, CinemaArtworkKind.LOGO, CinemaArtworkKind.CLEARART],
  [CinemaArtworkOwnerType.SHOW]: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP, CinemaArtworkKind.LOGO, CinemaArtworkKind.CLEARART],
  [CinemaArtworkOwnerType.SEASON]: [CinemaArtworkKind.POSTER],
  [CinemaArtworkOwnerType.EPISODE]: [],
}

export const ARTWORK_RUNGS = ['xsmall_nocrop', 'small_nocrop', 'medium_nocrop', 'large_nocrop', 'xlarge_nocrop'] as const
export type ArtworkRung = typeof ARTWORK_RUNGS[number]

// Rendered by the jobs. The rest are rendered the first time a client asks for them.
export const EAGER_RUNGS: readonly ArtworkRung[] = ['small_nocrop', 'medium_nocrop']

// Logos and clearart vary in height but sit in a box of fixed width, so they are measured across
const WIDTH_MEASURED: ReadonlySet<CinemaArtworkKind> = new Set([CinemaArtworkKind.LOGO, CinemaArtworkKind.CLEARART])

const TRANSPARENT: ReadonlySet<CinemaArtworkKind> = new Set([CinemaArtworkKind.LOGO, CinemaArtworkKind.CLEARART])

/*
 * The one dimension each size is capped at, from a watch face to a 4K screen. Nothing is ever
 * enlarged, so a cap above the source's own size yields the source's size.
 */
const LADDER: Record<CinemaArtworkKind, Partial<Record<ArtworkRung, number>>> = {
  [CinemaArtworkKind.POSTER]: { xsmall_nocrop: 120, small_nocrop: 240, medium_nocrop: 600, large_nocrop: 1200 },
  [CinemaArtworkKind.BACKDROP]: { xsmall_nocrop: 135, small_nocrop: 270, medium_nocrop: 720, large_nocrop: 1440, xlarge_nocrop: 2160 },
  [CinemaArtworkKind.STILL]: { xsmall_nocrop: 135, small_nocrop: 270, medium_nocrop: 720, large_nocrop: 1440 },
  [CinemaArtworkKind.BANNER]: { xsmall_nocrop: 200, small_nocrop: 400, medium_nocrop: 1000 },
  [CinemaArtworkKind.LOGO]: { xsmall_nocrop: 200, small_nocrop: 400, medium_nocrop: 800, large_nocrop: 1600 },
  [CinemaArtworkKind.CLEARART]: { xsmall_nocrop: 200, small_nocrop: 400, medium_nocrop: 800, large_nocrop: 1600 },
}

export function isWidthMeasured(kind: CinemaArtworkKind): boolean {
  return WIDTH_MEASURED.has(kind)
}

/**
 * The [width, height] cap of one size of one kind, or null when the kind has no such size.
 */
export function rungSizes(kind: CinemaArtworkKind, rung: ArtworkRung): [number | null, number | null] | null {
  const cap = LADDER[kind]?.[rung]
  if (!cap) {
    return null
  }
  return isWidthMeasured(kind) ? [cap, null] : [null, cap]
}

function eagerSizes(kind: CinemaArtworkKind): Record<string, [number | null, number | null]> {
  return Object.fromEntries(EAGER_RUNGS.map((rung) => [rung, rungSizes(kind, rung)]).filter(([, sizes]) => sizes))
}

/**
 * The sizes the artwork jobs render for each kind.
 */
export const SizesByKind: Partial<Record<CinemaArtworkKind, Record<string, [number | null, number | null]>>> =
  Object.fromEntries(Object.values(CinemaArtworkKind).map((kind) => [kind, eagerSizes(kind)]))

/**
 * What each kind is rendered as: transparent kinds keep their transparency in WebP.
 */
export function outputFor(kind: CinemaArtworkKind): { outputFormat: ThumbnailFormat, quality: number } {
  return { outputFormat: TRANSPARENT.has(kind) ? 'webp' : 'jpeg', quality: 85 }
}

/**
 * The smallest size at least as big as a requested width or height, converted through the image's
 * aspect ratio (width / height) when the request names the other dimension. Above the top of the
 * ladder, the top.
 */
export function snapRung(kind: CinemaArtworkKind, request: { w?: number, h?: number }, aspect: number): ArtworkRung {
  const across = isWidthMeasured(kind)
  const wanted = across
    ? (request.w ?? (request.h ?? 0) * aspect)
    : (request.h ?? (request.w ?? 0) / aspect)

  const rungs = ARTWORK_RUNGS.filter((rung) => LADDER[kind]?.[rung])
  return rungs.find((rung) => (LADDER[kind][rung] as number) >= wanted) ?? rungs[rungs.length - 1]
}
