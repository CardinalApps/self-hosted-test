import * as fs from 'fs'
import * as path from 'path'
import { Injectable, NotFoundException, StreamableFile } from '@nestjs/common'
import { Response } from 'express'

import { statWithRetry } from '../../utils/file'
import { SupportedVideoFileExtensions } from '../../utils/media'
import { parseRange, rangeLength } from './range'

export type VideoStreamTarget = {
  absolutePath: string,
  // Passed when the caller already has it (the File row), stat'd otherwise
  size?: number,
}

const CONTENT_TYPES: Record<string, string> = {
  [SupportedVideoFileExtensions.MP4]: 'video/mp4',
  [SupportedVideoFileExtensions.M4V]: 'video/mp4',
  [SupportedVideoFileExtensions.MOV]: 'video/quicktime',
  [SupportedVideoFileExtensions.WEBM]: 'video/webm',
  [SupportedVideoFileExtensions.MKV]: 'video/x-matroska',
  [SupportedVideoFileExtensions.AVI]: 'video/x-msvideo',
  [SupportedVideoFileExtensions.WMV]: 'video/x-ms-wmv',
  [SupportedVideoFileExtensions.TS]: 'video/mp2t',
  [SupportedVideoFileExtensions.M2TS]: 'video/mp2t',
  [SupportedVideoFileExtensions.FLV]: 'video/x-flv',
  [SupportedVideoFileExtensions.MPG]: 'video/mpeg',
  [SupportedVideoFileExtensions.VOB]: 'video/mpeg',
}

export const DEFAULT_VIDEO_CONTENT_TYPE = 'application/octet-stream'

// The container's real media type, which players use before they ever decode a frame.
export function videoContentType(absolutePathOrExtension: string): string {
  const extension = path.extname(absolutePathOrExtension) || absolutePathOrExtension

  return CONTENT_TYPES[extension.replace(/^\./, '').toLowerCase()] ?? DEFAULT_VIDEO_CONTENT_TYPE
}

/**
 * Direct play. The phase-1 branch serves the file as it sits on disk, with the
 * full Range handling a `<video>` element needs: suffix ranges, a clamped end,
 * and a 416 that tells the client the real size.
 */
@Injectable()
export class VideoStreamService {
  /**
   * Writes the status and headers onto `res` and returns the body to send, or
   * null when the response has no body (a 416).
   */
  async stream(
    target: string | VideoStreamTarget,
    rangeHeader: string | undefined,
    res: Response,
  ): Promise<StreamableFile | null> {
    const { absolutePath, size } = typeof target === 'string' ? { absolutePath: target, size: undefined } : target
    const contentType = videoContentType(absolutePath)
    const totalBytes = size ?? (await this.sizeOf(absolutePath))
    const range = parseRange(rangeHeader, totalBytes)

    if (range === 'unsatisfiable') {
      res.status(416)
      res.set({
        'Content-Type': contentType,
        'Content-Range': `bytes */${totalBytes}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, no-cache',
      })

      return null
    }

    if (!range) {
      res.status(200)
      res.set({
        'Content-Type': contentType,
        'Content-Length': String(totalBytes),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, no-cache',
      })

      return new StreamableFile(fs.createReadStream(absolutePath))
    }

    res.status(206)
    res.set({
      'Content-Type': contentType,
      'Content-Range': `bytes ${range.start}-${range.end}/${totalBytes}`,
      'Content-Length': String(rangeLength(range)),
      'Accept-Ranges': 'bytes',
      // The token travels in the query string, so no shared cache may keep this
      'Cache-Control': 'private, no-cache',
    })

    return new StreamableFile(fs.createReadStream(absolutePath, { start: range.start, end: range.end }))
  }

  // Network mounts drop stat calls transiently, so the retrying helper is used here too.
  private async sizeOf(absolutePath: string): Promise<number> {
    const stat = await statWithRetry(absolutePath)

    if (!stat) {
      throw new NotFoundException('The video file could not be read.')
    }

    return stat.size
  }
}
