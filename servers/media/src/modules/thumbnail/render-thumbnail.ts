import * as sharp from 'sharp'

import { CreateThumbnailWorkerInput } from './types'

/**
 * The sharp pipeline every thumbnail goes through. JPEG unless asked otherwise, at quality 100 unless
 * the caller asks for less; WebP keeps transparency, which JPEG would flatten.
 */
export async function renderThumbnail(input: CreateThumbnailWorkerInput): Promise<sharp.OutputInfo> {
  const image = sharp(input.sharpInput)
    .rotate()
    .resize({
      width: input.width,
      height: input.height,
      fit: input.fit || 'cover',
      position: input.position || 'centre',
      withoutEnlargement: !!input.withoutEnlargement,
    })

  const encoded = input.outputFormat === 'webp'
    ? image.webp({ quality: input.quality ?? 100, alphaQuality: 100, effort: 4, force: true })
    : image.jpeg({
      quality: input.quality ?? 100,
      progressive: true,
      // Full chroma is worth it at quality 100, and wasted bytes below it
      chromaSubsampling: (input.quality ?? 100) >= 100 ? '4:4:4' : '4:2:0',
      mozjpeg: (input.quality ?? 100) < 100,
      force: true,
    })

  return await encoded.toFile(input.outputPath)
}
