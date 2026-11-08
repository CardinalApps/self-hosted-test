import { CatalogArtworkItem } from '@cardinalapps/topology/dist/cjs'

import { CinemaArtworkKind } from '../cinema/enums'
import { pickArtwork } from './provider-artwork.service'

const item = (id: string, kind: CatalogArtworkItem['kind'], language: string | null, score: number): CatalogArtworkItem => ({
  id, kind, language, score, season: null, width: null, height: null, format: 'jpeg', alpha: false, provider: 'fanart', pageUrl: null, addedAt: null,
})

describe('pickArtwork', () => {
  const items = [
    item('art_de', 'poster', 'de', 99),
    item('art_en_low', 'poster', 'en', 1),
    item('art_en_high', 'poster', 'en', 7),
    item('art_textless', 'poster', null, 50),
    item('art_backdrop_en', 'backdrop', 'en', 90),
    item('art_backdrop_textless', 'backdrop', null, 2),
  ]

  it('prefers the language for a poster, then textless, then anything, by score', () => {
    expect(pickArtwork(items, CinemaArtworkKind.POSTER, ['en'])?.id).toBe('art_en_high')
    expect(pickArtwork(items, CinemaArtworkKind.POSTER, ['fr'])?.id).toBe('art_textless')
    expect(pickArtwork([item('art_de', 'poster', 'de', 1)], CinemaArtworkKind.POSTER, ['en'])?.id).toBe('art_de')
  })

  it('prefers a textless backdrop over a more popular one with text', () => {
    expect(pickArtwork(items, CinemaArtworkKind.BACKDROP, ['en'])?.id).toBe('art_backdrop_textless')
  })

  it('answers null when nothing of the kind is offered', () => {
    expect(pickArtwork(items, CinemaArtworkKind.LOGO, ['en'])).toBeNull()
    expect(pickArtwork([], CinemaArtworkKind.POSTER, ['en'])).toBeNull()
  })
})
