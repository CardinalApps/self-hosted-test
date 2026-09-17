import { findEpisodeStill, findFolderArtwork, mediaDirOf } from './cinema-artwork-thumbnails.service'
import { CinemaArtworkKind } from '../../cinema/enums'

describe('cinema artwork sidecar discovery', () => {
  describe('folder artwork', () => {
    it('finds a poster', () => {
      expect(findFolderArtwork(['Movie (2020).mkv', 'poster.jpg'], CinemaArtworkKind.POSTER)).toBe('poster.jpg')
    })

    it('finds a backdrop', () => {
      expect(findFolderArtwork(['backdrop.png'], CinemaArtworkKind.BACKDROP)).toBe('backdrop.png')
    })

    it('accepts folder and cover as poster aliases', () => {
      expect(findFolderArtwork(['folder.jpg'], CinemaArtworkKind.POSTER)).toBe('folder.jpg')
      expect(findFolderArtwork(['cover.webp'], CinemaArtworkKind.POSTER)).toBe('cover.webp')
    })

    it('accepts fanart as a backdrop alias', () => {
      expect(findFolderArtwork(['fanart.jpg'], CinemaArtworkKind.BACKDROP)).toBe('fanart.jpg')
    })

    it('prefers the canonical name over an alias', () => {
      expect(findFolderArtwork(['folder.jpg', 'cover.jpg', 'poster.png'], CinemaArtworkKind.POSTER)).toBe('poster.png')
      expect(findFolderArtwork(['fanart.jpg', 'backdrop.jpg'], CinemaArtworkKind.BACKDROP)).toBe('backdrop.jpg')
    })

    it('matches regardless of case', () => {
      expect(findFolderArtwork(['Poster.JPG'], CinemaArtworkKind.POSTER)).toBe('Poster.JPG')
    })

    it('does not treat a backdrop as a poster', () => {
      expect(findFolderArtwork(['backdrop.jpg'], CinemaArtworkKind.POSTER)).toBeUndefined()
    })

    it('ignores unsupported image types', () => {
      expect(findFolderArtwork(['poster.tiff', 'poster.bmp'], CinemaArtworkKind.POSTER)).toBeUndefined()
    })

    it('has no folder-level source for a still', () => {
      expect(findFolderArtwork(['poster.jpg'], CinemaArtworkKind.STILL)).toBeUndefined()
    })
  })

  describe('episode stills', () => {
    const stem = 'Sample Show - S01E02 - Second'

    it('finds an image named after the episode file', () => {
      expect(findEpisodeStill([`${stem}.mkv`, `${stem}.jpg`], stem)).toBe(`${stem}.jpg`)
    })

    it('finds the -thumb suffix', () => {
      expect(findEpisodeStill([`${stem}-thumb.png`], stem)).toBe(`${stem}-thumb.png`)
    })

    it('prefers the plain name over the -thumb suffix', () => {
      expect(findEpisodeStill([`${stem}-thumb.jpg`, `${stem}.jpg`], stem)).toBe(`${stem}.jpg`)
    })

    it('does not match another episode in the same folder', () => {
      expect(findEpisodeStill(['Sample Show - S01E01.jpg'], stem)).toBeUndefined()
    })
  })

  describe('media directory recovery', () => {
    it('strips the relative path off the absolute one', () => {
      expect(mediaDirOf('/srv/tv/Sample Show/Season 01/x.mkv', '/Sample Show/Season 01/x.mkv')).toBe('/srv/tv')
    })

    it('gives nothing when the two paths disagree', () => {
      expect(mediaDirOf('/srv/tv/x.mkv', '/movies/x.mkv')).toBe('')
    })
  })
})
