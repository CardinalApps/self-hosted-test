import { useEffect, useState } from 'react'

import type { VideoChapterMarker } from './types'

// WebVTT wants HH:MM:SS.mmm, and will not parse a cue that is missing the hours
const toTimestamp = (ms: number) => {
  const total = Math.max(0, ms)
  const hours = Math.floor(total / 3600000)
  const minutes = Math.floor((total % 3600000) / 60000)
  const seconds = Math.floor((total % 60000) / 1000)
  const millis = Math.floor(total % 1000)

  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    `${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`,
  ].join(':')
}

/* Media Chrome reads chapter markers from a chapters text track, so the markers the server sends
   as rows become a VTT file on the way in. A chapter with no end runs to the next one, or to the
   end of the video. */
export const chaptersToVTT = (chapters: VideoChapterMarker[], durationSeconds?: number): string => {
  const ordered = [...chapters].sort((a, b) => a.startMs - b.startMs)
  const endOfVideo = durationSeconds ? durationSeconds * 1000 : null

  const cues = ordered.map((chapter, index) => {
    const nextStart = ordered[index + 1]?.startMs ?? endOfVideo ?? chapter.startMs + 1000
    const endMs = chapter.endMs ?? nextStart

    if (endMs <= chapter.startMs) {
      return null
    }

    return [
      String(index + 1),
      `${toTimestamp(chapter.startMs)} --> ${toTimestamp(endMs)}`,
      chapter.title || `Chapter ${index + 1}`,
    ].join('\n')
  }).filter(Boolean)

  return ['WEBVTT', '', ...cues].join('\n\n')
}

/* The chapters track has to be a URL, and the rows are already in memory, so it is a blob. The URL
   is revoked when the chapters change or the player goes away, or the tab leaks one per film. */
export const useChapterTrackUrl = (chapters: VideoChapterMarker[], durationSeconds?: number): string | null => {
  const [url, setUrl] = useState<string | null>(null)
  const signature = JSON.stringify(chapters)

  useEffect(() => {
    if (!chapters.length || typeof URL.createObjectURL !== 'function') {
      setUrl(null)

      return
    }

    const blob = new Blob([chaptersToVTT(chapters, durationSeconds)], { type: 'text/vtt' })
    const objectUrl = URL.createObjectURL(blob)

    setUrl(objectUrl)

    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [signature, durationSeconds])

  return url
}
