import { EntityManager } from 'typeorm'

import { Video } from './video.entity'
import { VideoStream } from './video-stream.entity'
import { VideoChapter } from './video-chapter.entity'
import { VideoProbeResult } from './types'

/*
  How a probe lands in the database, shared by the indexer (first probe) and the VIDEO_PROBE job
  (re-probe), so a row reads the same whichever of the two wrote it.
*/

/**
 * The Video columns a probe decides. The file link and the row id are the caller's.
 */
export function videoColumnsFromProbe(probe: VideoProbeResult): Partial<Video> {
  const primaryVideo = probe.streams.find((stream) => stream.kind === 'video')
  const defaultAudio = probe.streams.find((stream) => stream.kind === 'audio' && stream.isDefault)
    ?? probe.streams.find((stream) => stream.kind === 'audio')

  return {
    container: probe.container,
    durationSeconds: probe.durationSeconds ?? null,
    width: probe.width ?? primaryVideo?.width ?? null,
    height: probe.height ?? primaryVideo?.height ?? null,
    rotation: probe.rotation ?? 0,
    frameRate: probe.frameRate ?? null,
    videoCodec: primaryVideo?.codec ?? null,
    videoCodecString: primaryVideo?.codecString ?? null,
    bitDepth: probe.bitDepth ?? null,
    hdrFormat: probe.hdrFormat ?? null,
    audioCodec: defaultAudio?.codec ?? null,
    audioChannels: defaultAudio?.channels ?? null,
    bitrate: primaryVideo?.bitrate ?? null,
    title: probe.tags?.title != null ? String(probe.tags.title) : null,
    hasEmbeddedArtwork: (probe.embeddedArtwork ?? []).length > 0,
    probeProvider: probe.provider,
    probeVersion: probe.providerVersion,
    probedAt: new Date(),
  } as Partial<Video>
}

/**
 * Replaces a video's stream and chapter rows with the ones in the probe.
 */
export async function replaceProbedTracks(manager: EntityManager, video: Video, probe: VideoProbeResult): Promise<void> {
  await manager.delete(VideoStream, { video: { id: video.id } })
  await manager.delete(VideoChapter, { video: { id: video.id } })

  if (probe.streams.length) {
    await manager.save(VideoStream, probe.streams.map((stream) => ({
      video,
      streamIndex: stream.index,
      kind: stream.kind,
      codec: stream.codec,
      codecString: stream.codecString ?? null,
      language: stream.language ?? null,
      title: stream.title ?? null,
      isDefault: !!stream.isDefault,
      isForced: !!stream.isForced,
      isHearingImpaired: !!stream.isHearingImpaired,
      channels: stream.channels ?? null,
      channelLayout: stream.channelLayout ?? null,
      sampleRate: stream.sampleRate ?? null,
      width: stream.width ?? null,
      height: stream.height ?? null,
      bitrate: stream.bitrate ?? null,
    } as Partial<VideoStream>)))
  }

  if (probe.chapters.length) {
    await manager.save(VideoChapter, probe.chapters.map((chapter) => ({
      video,
      chapterIndex: chapter.index,
      startMs: chapter.startMs,
      endMs: chapter.endMs ?? null,
      title: chapter.title ?? null,
    } as Partial<VideoChapter>)))
  }
}
