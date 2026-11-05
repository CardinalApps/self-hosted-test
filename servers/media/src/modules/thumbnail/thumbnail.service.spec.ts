import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

import { isThumbnailSourceExtension, unrenderableImageReason } from './thumbnail.service'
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

describe('unrenderableImageReason', () => {
  const fixture = path.resolve(__dirname, '../../../tests/fixtures/video/cover.jpg')
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(40)])
  const bmp = Buffer.concat([Buffer.from('BM'), Buffer.alloc(60)])

  it('passes the images sharp decodes', async () => {
    expect(await unrenderableImageReason(fixture)).toBeNull()
    expect(await unrenderableImageReason(fs.readFileSync(fixture))).toBeNull()
    expect(await unrenderableImageReason(webp)).toBeNull()
  })

  it('names an image format sharp cannot decode', async () => {
    expect(await unrenderableImageReason(bmp)).toBe('unsupported image format (BMP)')
  })

  it('names a file that is not an image at all', async () => {
    expect(await unrenderableImageReason(Buffer.from('<html><body>Not found</body></html>'))).toBe('not an image')
  })

  it('names an empty file, and one that cannot be read', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbnail-spec-'))
    const empty = path.join(dir, 'poster.jpg')
    fs.writeFileSync(empty, '')

    try {
      expect(await unrenderableImageReason(empty)).toBe('empty file')
      expect(await unrenderableImageReason(Buffer.alloc(0))).toBe('empty file')
      expect(await unrenderableImageReason(path.join(dir, 'missing.jpg'))).toBe('unreadable file')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
