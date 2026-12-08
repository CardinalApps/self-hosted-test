import * as path from 'path'

import { ConvertibleSubtitleExtensions } from '../video/subtitles/srt-to-vtt'

/**
 * External subtitle files are never stored in the database: a file dropped next to a
 * video tonight has to show up on the next page load, so the detail endpoints list the
 * video's folder live and parse the names.
 */
export type CinemaSubtitleFile = {
  file: string
  language?: string
  isForced: boolean
  isHearingImpaired: boolean
  format: string
  // Whether the server can hand this one to a browser as WebVTT
  isConvertible: boolean
}

// Listed in the menu; the bitmap formats cannot be served until burn-in exists
export const SubtitleExtensions = ['srt', 'vtt', 'ass', 'ssa', 'sub', 'idx'] as const

const FORCED_FLAGS = ['forced']
const HEARING_IMPAIRED_FLAGS = ['sdh', 'hi', 'cc']

// `<stem>[.lang][.forced|.sdh|.hi|.cc].ext`, which is the documented sidecar grammar
export function parseSubtitleFileName(fileName: string, videoStem: string): CinemaSubtitleFile | null {
  if (!fileName.startsWith(`${videoStem}.`)) {
    return null
  }

  const segments = fileName.slice(videoStem.length + 1).split('.').filter((segment) => segment.length)
  const format = segments.pop()?.toLowerCase()

  if (!format || !(SubtitleExtensions as readonly string[]).includes(format)) {
    return null
  }

  let isForced = false
  let isHearingImpaired = false

  while (segments.length) {
    const flag = segments[segments.length - 1].toLowerCase()

    if (FORCED_FLAGS.includes(flag)) {
      isForced = true
    } else if (HEARING_IMPAIRED_FLAGS.includes(flag)) {
      isHearingImpaired = true
    } else {
      break
    }

    segments.pop()
  }

  return {
    file: fileName,
    language: segments.length ? segments.join('.') : undefined,
    isForced,
    isHearingImpaired,
    format,
    isConvertible: (ConvertibleSubtitleExtensions as readonly string[]).includes(format),
  }
}

/**
 * Picks the subtitle files belonging to one video out of its folder's entries.
 */
export function listSubtitlesForVideo(videoFileName: string, folderEntries: string[]): CinemaSubtitleFile[] {
  const stem = path.parse(videoFileName).name

  return folderEntries
    .map((entry) => parseSubtitleFileName(entry, stem))
    .filter((subtitle): subtitle is CinemaSubtitleFile => !!subtitle)
    .sort((a, b) => a.file.localeCompare(b.file))
}
