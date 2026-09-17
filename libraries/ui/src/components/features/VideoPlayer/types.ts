/* One subtitle track. External tracks are sidecar files the server can serve as WebVTT; embedded
   ones live inside the container and have no URL until extraction ships, so they are listed and
   not selectable. */
export type VideoSubtitleTrack = {
  id: string,
  label: string,
  language?: string,
  src?: string,
  kind: 'external' | 'embedded',
  isForced?: boolean,
  isHearingImpaired?: boolean,
  isDefault?: boolean,
}

export type VideoChapterMarker = {
  startMs: number,
  endMs?: number,
  title?: string,
}

/* One playable thing. The player always takes an ordered list of these - parts, pre-rolls,
   trailers, a theater's programme - never a single source. */
export type VideoSource = {
  videoId: string,
  queueItemId?: string,
  src: string,
  mimeType: string,
  /* An RFC 6381 codec list, passed to canPlayType so an undecodable file is caught before it
     is ever handed to the element. */
  codecString?: string,
  title: string,
  subtitle?: string,
  durationSeconds?: number,
  poster?: string,
  subtitles: VideoSubtitleTrack[],
  chapters: VideoChapterMarker[],
  resumeAtSeconds?: number,
}

export type VideoProgressReason = 'interval' | 'pause' | 'seek' | 'unload' | 'ended'

export type VideoProgressReport = {
  videoId: string,
  queueItemId?: string,
  positionSeconds: number,
  durationSeconds: number,
  reason: VideoProgressReason,
}

export type VideoProgressHandler = (report: VideoProgressReport) => void
