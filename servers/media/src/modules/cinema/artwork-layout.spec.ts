import { ARTWORK_RUNGS, EAGER_RUNGS, SizesByKind, outputFor, rungSizes, snapRung } from './artwork-layout'
import { CinemaArtworkKind } from './enums'

describe('the artwork size ladder', () => {
  it('renders only the everyday sizes up front, by height for pictures and by width for logos', () => {
    expect(SizesByKind[CinemaArtworkKind.POSTER]).toEqual({ small_nocrop: [null, 240], medium_nocrop: [null, 600] })
    expect(SizesByKind[CinemaArtworkKind.BACKDROP]).toEqual({ small_nocrop: [null, 270], medium_nocrop: [null, 720] })
    expect(SizesByKind[CinemaArtworkKind.LOGO]).toEqual({ small_nocrop: [400, null], medium_nocrop: [800, null] })
    expect(EAGER_RUNGS).toEqual(['small_nocrop', 'medium_nocrop'])
  })

  it('knows the sizes rendered on demand, and which kinds have them', () => {
    expect(rungSizes(CinemaArtworkKind.BACKDROP, 'xlarge_nocrop')).toEqual([null, 2160])
    expect(rungSizes(CinemaArtworkKind.POSTER, 'xsmall_nocrop')).toEqual([null, 120])
    expect(rungSizes(CinemaArtworkKind.POSTER, 'xlarge_nocrop')).toBeNull()
    expect(ARTWORK_RUNGS).toHaveLength(5)
  })

  it('renders transparent kinds as WebP and everything else as JPEG, both at quality 85', () => {
    expect(outputFor(CinemaArtworkKind.LOGO)).toEqual({ outputFormat: 'webp', quality: 85 })
    expect(outputFor(CinemaArtworkKind.CLEARART)).toEqual({ outputFormat: 'webp', quality: 85 })
    expect(outputFor(CinemaArtworkKind.POSTER)).toEqual({ outputFormat: 'jpeg', quality: 85 })
  })
})

describe('snapRung', () => {
  it('rounds a height up to the next size', () => {
    expect(snapRung(CinemaArtworkKind.POSTER, { h: 100 }, 2 / 3)).toBe('xsmall_nocrop')
    expect(snapRung(CinemaArtworkKind.POSTER, { h: 241 }, 2 / 3)).toBe('medium_nocrop')
    expect(snapRung(CinemaArtworkKind.BACKDROP, { h: 2000 }, 16 / 9)).toBe('xlarge_nocrop')
  })

  it('converts a width through the image\'s own shape', () => {
    // A 2:3 poster 400 wide is 600 tall
    expect(snapRung(CinemaArtworkKind.POSTER, { w: 400 }, 2 / 3)).toBe('medium_nocrop')
    // A 16:9 backdrop 1920 wide is 1080 tall
    expect(snapRung(CinemaArtworkKind.BACKDROP, { w: 1920 }, 16 / 9)).toBe('large_nocrop')
  })

  it('measures logos by width', () => {
    expect(snapRung(CinemaArtworkKind.LOGO, { w: 300 }, 800 / 310)).toBe('small_nocrop')
    expect(snapRung(CinemaArtworkKind.LOGO, { h: 310 }, 800 / 310)).toBe('medium_nocrop')
  })

  it('caps at the largest size the kind has', () => {
    expect(snapRung(CinemaArtworkKind.POSTER, { h: 5000 }, 2 / 3)).toBe('large_nocrop')
  })
})
