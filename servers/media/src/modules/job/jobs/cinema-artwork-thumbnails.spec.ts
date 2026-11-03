import { findEpisodeStill, findFolderArtwork, findVideoArtwork, mediaDirOf } from './cinema-artwork-thumbnails.service'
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

  describe('artwork named after the movie file', () => {
    const stem = 'Independence.Day.1996.1080p.BluRay.x264-nikt0'
    const folder = [`${stem}.fanart.jpg`, `${stem}.jpg`, `${stem}.mkv`, `${stem}.nfo`]

    it('reads <stem>.jpg as the poster and <stem>.fanart.jpg as the backdrop', () => {
      expect(findVideoArtwork(folder, stem, CinemaArtworkKind.POSTER)).toBe(`${stem}.jpg`)
      expect(findVideoArtwork(folder, stem, CinemaArtworkKind.BACKDROP)).toBe(`${stem}.fanart.jpg`)
    })

    it('reads the -poster and -fanart suffixes', () => {
      expect(findVideoArtwork(['Movie (2020)-poster.png'], 'Movie (2020)', CinemaArtworkKind.POSTER)).toBe('Movie (2020)-poster.png')
      expect(findVideoArtwork(['Movie (2020)-fanart.webp'], 'Movie (2020)', CinemaArtworkKind.BACKDROP)).toBe('Movie (2020)-fanart.webp')
    })

    it('prefers the -poster suffix over the bare file name', () => {
      expect(findVideoArtwork(['Movie (2020).jpg', 'Movie (2020)-poster.jpg'], 'Movie (2020)', CinemaArtworkKind.POSTER))
        .toBe('Movie (2020)-poster.jpg')
    })

    it('matches regardless of case', () => {
      expect(findVideoArtwork(['MOVIE (2020)-FANART.JPG'], 'Movie (2020)', CinemaArtworkKind.BACKDROP)).toBe('MOVIE (2020)-FANART.JPG')
    })

    it('does not take a backdrop for a poster, or another movie\'s artwork', () => {
      expect(findVideoArtwork([`${stem}.fanart.jpg`], stem, CinemaArtworkKind.POSTER)).toBeUndefined()
      expect(findVideoArtwork(['Other (2019).jpg', 'Other (2019)-fanart.jpg'], 'Movie (2020)', CinemaArtworkKind.POSTER)).toBeUndefined()
      expect(findVideoArtwork(['Other (2019).jpg', 'Other (2019)-fanart.jpg'], 'Movie (2020)', CinemaArtworkKind.BACKDROP)).toBeUndefined()
    })

    it('has no file-level source for a still', () => {
      expect(findVideoArtwork([`${stem}.jpg`], stem, CinemaArtworkKind.STILL)).toBeUndefined()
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
