import { isThumbnailSourceExtension } from './thumbnail.service'
import { SupportedVideoFileExtensions } from '../../utils/media'

describe('thumbnail source extensions', () => {
  it.each(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'])('accepts %s', (extension) => {
    expect(isThumbnailSourceExtension(extension)).toBe(true)
  })

  /*
   * Video containers became "supported file extensions" when Cinema arrived, which let an mkv
   * through a guard that was only ever meant to admit images. Sharp then failed inside a worker
   * thread, where the failure reads as a thumbnail that silently never appeared.
   */
  it.each(Object.values(SupportedVideoFileExtensions))('rejects the video container %s', (extension) => {
    expect(isThumbnailSourceExtension(extension)).toBe(false)
  })

  it.each(['mp3', 'flac', 'm4a'])('rejects the audio file %s', (extension) => {
    expect(isThumbnailSourceExtension(extension)).toBe(false)
  })

  it('ignores case and a leading dot', () => {
    expect(isThumbnailSourceExtension('.JPG')).toBe(true)
    expect(isThumbnailSourceExtension('.MKV')).toBe(false)
  })

  it('rejects nothing at all', () => {
    expect(isThumbnailSourceExtension(undefined)).toBe(false)
    expect(isThumbnailSourceExtension('')).toBe(false)
  })
})
