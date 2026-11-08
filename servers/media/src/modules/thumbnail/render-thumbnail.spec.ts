import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as sharp from 'sharp'

import { renderThumbnail } from './render-thumbnail'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-thumbnail-'))

// A noisy photo-like image, so encoder settings show up in the byte count
async function photo(): Promise<Buffer> {
  const width = 800
  const height = 1200
  const raw = Buffer.alloc(width * height * 3)
  for (let i = 0; i < raw.length; i++) {
    raw[i] = (i * 7919) % 251
  }
  return await sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 100 }).toBuffer()
}

async function transparentLogo(): Promise<Buffer> {
  return await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="310"><circle cx="400" cy="155" r="120" fill="red"/></svg>'))
    .png()
    .toBuffer()
}

function input(sharpInput: Buffer, name: string, extra: Record<string, unknown>) {
  return {
    sharpInput,
    width: null,
    height: 300,
    fit: 'cover' as const,
    withoutEnlargement: true,
    cacheDir: 'x',
    outputPath: path.join(dir, name),
    outputFileName: name,
    ...extra,
  }
}

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('renderThumbnail', () => {
  it('writes JPEG at quality 100 by default', async () => {
    const info = await renderThumbnail(input(await photo(), 'default.jpeg', {}))
    expect(info).toMatchObject({ format: 'jpeg', height: 300, width: 200 })
  })

  it('writes a smaller JPEG when asked for a lower quality', async () => {
    const source = await photo()
    const full = await renderThumbnail(input(source, 'q100.jpeg', {}))
    const reduced = await renderThumbnail(input(source, 'q85.jpeg', { quality: 85 }))
    expect(reduced.size).toBeLessThan(full.size)
  })

  it('keeps transparency in WebP', async () => {
    await renderThumbnail(input(await transparentLogo(), 'logo.webp', { width: 400, height: null, outputFormat: 'webp', quality: 85 }))
    const meta = await sharp(path.join(dir, 'logo.webp')).metadata()
    expect(meta).toMatchObject({ format: 'webp', width: 400, hasAlpha: true })
  })

  it('never enlarges', async () => {
    const info = await renderThumbnail(input(await transparentLogo(), 'small.webp', { width: 1600, height: null, outputFormat: 'webp' }))
    expect(info.width).toBe(800)
  })
})
