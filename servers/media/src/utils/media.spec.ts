import { musicFileMimeType } from './media'

describe('Utils: media', () => {
  describe('musicFileMimeType()', () => {
    it.each([
      ['mp3', 'audio/mpeg'],
      ['flac', 'audio/flac'],
      ['m4a', 'audio/mp4'],
      ['wav', 'audio/wav'],
      ['aac', 'audio/aac'],
      ['opus', 'audio/ogg'],
      ['ogg', 'audio/ogg'],
      ['wma', 'audio/x-ms-wma'],
      ['ape', 'audio/ape'],
      ['wv', 'audio/wavpack'],
      ['dsf', 'audio/dsf'],
      ['aiff', 'audio/aiff'],
      ['aif', 'audio/aiff'],
    ])('maps .%s to %s', (extension, expected) => {
      expect(musicFileMimeType({ extension })).toBe(expected)
    })

    it('ignores extension case', () => {
      expect(musicFileMimeType({ extension: 'FLAC' })).toBe('audio/flac')
    })

    it('prefers the extension over the sniffed type, whose names browsers do not all know', () => {
      expect(musicFileMimeType({ extension: 'flac', mimeType: 'audio/x-flac' })).toBe('audio/flac')
      expect(musicFileMimeType({ extension: 'wav', mimeType: 'audio/vnd.wave' })).toBe('audio/wav')
    })

    it('falls back to the sniffed audio type for an unknown extension', () => {
      expect(musicFileMimeType({ extension: 'mka', mimeType: 'audio/x-matroska' })).toBe('audio/x-matroska')
    })

    it('falls back to a generic binary type when nothing is known', () => {
      expect(musicFileMimeType({ extension: 'xyz' })).toBe('application/octet-stream')
      expect(musicFileMimeType({ extension: 'xyz', mimeType: 'image/png' })).toBe('application/octet-stream')
    })
  })
})
