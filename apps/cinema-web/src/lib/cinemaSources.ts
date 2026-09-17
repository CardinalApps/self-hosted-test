import {
  cinemaSubtitleUrl,
  episodeStreamUrl,
  movieStreamUrl,
} from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'

import type {
  VideoChapterMarker,
  VideoSource,
  VideoSubtitleTrack,
} from '@cardinalapps/ui/src/components/features/VideoPlayer'

import type {
  CinemaVersion,
  CinemaVideo,
  CinemaVideoDetail,
} from '@cardinalapps/ui/src/store/types/cinema'

export type CinemaMediaKind = 'movie' | 'episode'

/*
 * One thing to play, before it has a queue item. A movie version, or an episode, contributes one
 * of these per part, and the player is handed them in order.
 */
export type CinemaPlayable = {
  kind: CinemaMediaKind,
  part: CinemaVideoDetail,
  title: string,
  subtitle?: string,
  poster?: string,
  resumeAtSeconds?: number,
}

const CONTAINER_MIME_TYPES: Record<string, string> = {
  matroska: 'video/x-matroska',
  webm: 'video/webm',
  mp4: 'video/mp4',
  quicktime: 'video/quicktime',
}

// The file's own type when the indexer recorded one, and the container's otherwise
export const mimeTypeOf = (video: CinemaVideo): string => (
  video?.file?.mimeType || CONTAINER_MIME_TYPES[video?.container] || ''
)

/*
 * The codec list canPlayType is asked about: the video track plus the default audio track. Only
 * the header probe fills these in today, so a file with no codec strings is asked about by
 * container alone, which is the honest question rather than a guess.
 */
export const codecStringOf = (video: CinemaVideo): string | undefined => {
  const streams = video?.streams ?? []
  const videoCodec = streams.find((stream) => stream.kind === 'video' && stream.codecString)?.codecString
    || video?.videoCodecString
  const audioStreams = streams.filter((stream) => stream.kind === 'audio' && stream.codecString)
  const audioCodec = (audioStreams.find((stream) => stream.isDefault) ?? audioStreams[0])?.codecString
  const parts = [videoCodec, audioCodec].filter(Boolean)

  return parts.length ? parts.join(', ') : undefined
}

// A language tag as the reader's own locale names it, falling back to the tag the container carried
const languageLabel = (language?: string): string | undefined => {
  if (!language) {
    return undefined
  }

  try {
    return new Intl.DisplayNames(undefined, { type: 'language' }).of(language) || language
  } catch {
    return language
  }
}

/*
 * Every subtitle the viewer could ask for. Sidecar files the server can convert get a URL;
 * bitmap sidecars and tracks inside the container are listed without one, so the menu can show
 * that they exist and say why they are not selectable yet.
 */
const subtitlesOf = (part: CinemaVideoDetail): VideoSubtitleTrack[] => {
  const external: VideoSubtitleTrack[] = (part.subtitles ?? []).map((subtitle) => ({
    id: `file:${subtitle.file}`,
    label: languageLabel(subtitle.language) ?? subtitle.file,
    language: subtitle.language,
    src: subtitle.isConvertible ? cinemaSubtitleUrl(part.videoId, subtitle.file) : undefined,
    kind: subtitle.isConvertible ? 'external' : 'embedded',
    isForced: subtitle.isForced,
    isHearingImpaired: subtitle.isHearingImpaired,
  }))

  const embedded: VideoSubtitleTrack[] = (part.video?.streams ?? [])
    .filter((stream) => stream.kind === 'subtitle')
    .map((stream) => ({
      id: `stream:${stream.streamIndex}`,
      label: languageLabel(stream.language) ?? stream.title ?? `#${stream.streamIndex}`,
      language: stream.language,
      kind: 'embedded',
      isForced: stream.isForced,
      isHearingImpaired: stream.isHearingImpaired,
    }))

  return [...external, ...embedded]
}

const chaptersOf = (part: CinemaVideoDetail): VideoChapterMarker[] => (
  (part.video?.chapters ?? []).map((chapter) => ({
    startMs: chapter.startMs,
    endMs: chapter.endMs,
    title: chapter.title,
  }))
)

// Turns one playable into the source the player takes, once its queue item exists
export const toVideoSource = (playable: CinemaPlayable, queueItemId?: string): VideoSource => {
  const { part, kind } = playable

  return {
    videoId: part.videoId,
    queueItemId,
    src: kind === 'movie' ? movieStreamUrl(part.videoId) : episodeStreamUrl(part.videoId),
    mimeType: mimeTypeOf(part.video),
    codecString: codecStringOf(part.video),
    title: playable.title,
    subtitle: playable.subtitle,
    durationSeconds: part.video?.durationSeconds,
    poster: playable.poster,
    subtitles: subtitlesOf(part),
    chapters: chaptersOf(part),
    resumeAtSeconds: playable.resumeAtSeconds,
  }
}

/*
 * A version's parts, in order, as one run of playables. Only the part the viewer stopped in
 * carries the resume position; the ones after it start from the top.
 */
export const versionToPlayables = (
  version: CinemaVersion,
  context: {
    kind: CinemaMediaKind,
    title: string,
    subtitle?: string,
    poster?: string,
    resume?: { videoId: string, positionSeconds: number, completed: boolean } | null,
  },
): CinemaPlayable[] => (
  (version?.parts ?? []).map((part) => ({
    kind: context.kind,
    part,
    title: context.title,
    subtitle: context.subtitle,
    poster: context.poster,
    resumeAtSeconds: context.resume
      && !context.resume.completed
      && context.resume.videoId === part.videoId
      && context.resume.positionSeconds > 0
      ? context.resume.positionSeconds
      : undefined,
  }))
)

// The version to play when nobody picked one: the first the server listed, which is the primary
export const primaryVersion = (versions?: CinemaVersion[]): CinemaVersion | undefined => versions?.[0]

// Whether the browser can decode this version without the transcoder that is not built yet
export const versionSourceShape = (version?: CinemaVersion) => {
  const video = version?.parts?.[0]?.video

  return video ? { mimeType: mimeTypeOf(video), codecString: codecStringOf(video) } : null
}
