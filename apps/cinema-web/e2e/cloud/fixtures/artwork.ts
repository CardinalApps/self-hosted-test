import type { ArtworkCredit, ArtworkOptionsView, PickableArtworkKind } from '../../../../../libraries/ui/src/store/apis/cinemaArtwork'
import type { CinemaArtwork } from '../../../../../libraries/ui/src/store/types/cinema'

import { artworkSvg } from './art'

import type { MediaFixture } from './media'

/*
  The Media Server's provider-artwork routes: each title's online options per kind, a pick, and the
  providers' credits. A pick rewrites the owner's artwork row, as the server does, so the page's art
  gets a new version. Seasons have no rows in the library fixture; their picks are kept here.
*/

export const CREDITS: ArtworkCredit[] = [
  { id: 'fanart', name: 'fanart.tv', url: 'https://fanart.tv', logoUrl: null, attribution: 'Artwork from fanart.tv, used under its terms.', contributeUrl: 'https://fanart.tv/get-involved/' },
  { id: 'tmdb', name: 'TMDB', url: 'https://www.themoviedb.org', logoUrl: null, attribution: 'This product uses the TMDB API but is not endorsed or certified by TMDB.', contributeUrl: null },
]

const SIZES: Record<PickableArtworkKind, [number, number]> = {
  poster: [1000, 1500],
  backdrop: [1920, 1080],
  logo: [800, 310],
  clearart: [1000, 562],
}

type OwnerType = 'movie' | 'show' | 'season'

export const optionId = (ownerId: string, kind: string, n: number) => `opt-${ownerId}-${kind}-${n}`

const optionsOf = (ownerId: string, kind: PickableArtworkKind) => {
  const [width, height] = SIZES[kind]
  return [
    { n: 1, provider: 'fanart', language: 'en' },
    { n: 2, provider: 'tmdb', language: 'fr' },
    { n: 3, provider: 'fanart', language: null },
  ].map(({ n, provider, language }) => ({
    id: optionId(ownerId, kind, n),
    language,
    width,
    height,
    format: 'jpeg' as const,
    score: 10 - n,
    provider,
    previewUrl: `/api/v1/cinema/artwork/previews/${optionId(ownerId, kind, n)}`,
  }))
}

const seasonRows = new WeakMap<MediaFixture, Map<string, CinemaArtwork[]>>()

const rowsOf = (media: MediaFixture, ownerType: OwnerType, ownerId: string): CinemaArtwork[] | null => {
  if (ownerType === 'movie') return media.movies.find((each) => each.movieId === ownerId)?.artwork ?? null
  if (ownerType === 'show') return media.shows.find((each) => each.tvShowId === ownerId)?.artwork ?? null
  if (!media.shows.some((show) => show.seasons.some((season) => season.tvSeasonId === ownerId))) return null
  const seasons = seasonRows.get(media) ?? new Map<string, CinemaArtwork[]>()
  seasonRows.set(media, seasons)
  const rows = seasons.get(ownerId) ?? []
  seasons.set(ownerId, rows)
  return rows
}

const pickedIds = new WeakMap<MediaFixture, Set<string>>()

const picked = (media: MediaFixture) => {
  let set = pickedIds.get(media)
  if (!set) {
    set = new Set()
    pickedIds.set(media, set)
  }
  return set
}

// Gives an owner's kind provider artwork, as the server's automatic artwork job would.
export const providerArt = (media: MediaFixture, ownerType: OwnerType, ownerId: string, kind: PickableArtworkKind, provider: string, catalogItemId: string | null = null) => {
  const rows = rowsOf(media, ownerType, ownerId)
  if (!rows) throw new Error(`No ${ownerType} ${ownerId}`)
  const row: CinemaArtwork = {
    artworkId: `art-${ownerId}-${kind}-${catalogItemId ?? provider}`,
    ownerType,
    ownerId,
    kind,
    size: 'small_nocrop',
    relativeSrc: `${ownerId}/${kind}.jpg`,
    source: 'provider',
    provider,
    catalogItemId,
  }
  const at = rows.findIndex((each) => each.kind === kind)
  if (at >= 0) rows[at] = row
  else rows.push(row)
}

const view = (media: MediaFixture, ownerType: OwnerType, ownerId: string, kind: PickableArtworkKind): ArtworkOptionsView => {
  const row = rowsOf(media, ownerType, ownerId)?.find((each) => each.kind === kind)
  return {
    kind,
    reason: null,
    current: {
      source: row?.source ?? null,
      provider: row?.provider ?? null,
      catalogItemId: row?.catalogItemId ?? null,
      picked: picked(media).has(`${ownerId}:${kind}`),
    },
    options: optionsOf(ownerId, kind),
    providers: [{ id: 'fanart', status: 'ok' }, { id: 'tmdb', status: 'ok' }],
  }
}

type ArtworkRequest = { method: string, api: string, query: URLSearchParams, body: unknown }
type ArtworkReply = { status: number, body?: unknown, contentType?: string, raw?: string }

const OWNER = /^\/cinema\/(?:(movie)|tv\/(show|season))\/([^/]+)\/artwork\/(options|poster|backdrop|logo|clearart)$/

export const answerArtwork = ({ method, api, query, body }: ArtworkRequest, media: MediaFixture): ArtworkReply | null => {
  if (api === '/cinema/artwork/credits') return { status: 200, body: CREDITS }

  const preview = api.match(/^\/cinema\/artwork\/previews\/(opt-(.+)-(poster|backdrop|logo|clearart)-\d)$/)
  if (preview) return { status: 200, contentType: 'image/svg+xml', raw: artworkSvg(preview[1], preview[3], preview[1].slice(-1)) }

  const found = api.match(OWNER)
  if (!found) return null
  const ownerType = (found[1] ?? found[2]) as OwnerType
  const ownerId = found[3]
  if (!rowsOf(media, ownerType, ownerId)) return { status: 404, body: { message: 'Not found' } }

  if (found[4] === 'options' && method === 'GET') {
    return { status: 200, body: view(media, ownerType, ownerId, (query.get('kind') ?? 'poster') as PickableArtworkKind) }
  }

  if (found[4] !== 'options' && method === 'PUT') {
    const kind = found[4] as PickableArtworkKind
    const { catalogItemId, automatic } = (body ?? {}) as { catalogItemId?: string, automatic?: boolean }
    const key = `${ownerId}:${kind}`
    if (automatic) {
      picked(media).delete(key)
      providerArt(media, ownerType, ownerId, kind, 'fanart', optionId(ownerId, kind, 1))
    } else {
      const option = optionsOf(ownerId, kind).find((each) => each.id === catalogItemId)
      if (!option) return { status: 400, body: { message: 'That artwork is not one of the options.' } }
      picked(media).add(key)
      providerArt(media, ownerType, ownerId, kind, option.provider, option.id)
    }
    return { status: 200, body: view(media, ownerType, ownerId, kind) }
  }

  return null
}
