import mediaServerAPI from '@cardinalapps/ui/src/lib/mediaServer/mediaServerAPI'
import { cinemaSubtitleUrl, episodeStreamUrl, movieStreamUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import type { VideoSource } from '@cardinalapps/ui/src/components/features/VideoPlayer/types'

export const isEpisodeSource = (source?: VideoSource | null) => !!source?.src.includes('/cinema/episode/stream/')

const streamPath = (source: VideoSource) => (
  `/cinema/${isEpisodeSource(source) ? 'episode' : 'movie'}/stream/${encodeURIComponent(source.videoId)}`
)

const SIDECAR = 'file:'

/*
  The same source with URLs made again, so they carry the token as it is now: a media element can't
  send a header, so its token is fixed in the URL when the source is made, and expires.
*/
export const refreshSource = (source: VideoSource): VideoSource => ({
  ...source,
  src: isEpisodeSource(source) ? episodeStreamUrl(source.videoId) : movieStreamUrl(source.videoId),
  subtitles: source.subtitles.map((track) => (
    track.src && track.id.startsWith(SIDECAR)
      ? { ...track, src: cinemaSubtitleUrl(source.videoId, track.id.slice(SIDECAR.length)) }
      : track
  )),
})

/*
  Asks the server for the first byte of a source's file, for what the element won't say: an element
  that fails only knows it failed. 0 is no answer at all. The request also refreshes a token that is
  about to expire, as every API request does.
*/
export const probeSource = async (source: VideoSource): Promise<number> => {
  try {
    const res = await mediaServerAPI<Response>(streamPath(source), 'GET', { returnRaw: true, headers: { Range: 'bytes=0-0' } })

    void res.body?.cancel().catch(() => {})

    return res.status
  } catch {
    return 0
  }
}

// A sidecar subtitle's WebVTT, fetched as the API is so it reaches across origins and the relay.
export const loadSubtitle = async (videoId: string, trackId: string): Promise<string | null> => {
  if (!trackId.startsWith(SIDECAR)) {
    return null
  }

  try {
    const file = trackId.slice(SIDECAR.length)
    const res = await mediaServerAPI<Response>(
      `/cinema/subtitles/${encodeURIComponent(videoId)}?file=${encodeURIComponent(file)}`,
      'GET',
      { returnRaw: true },
    )

    return res.ok ? await res.text() : null
  } catch {
    return null
  }
}

export const hostOf = (source?: VideoSource | null): string | null => {
  try {
    return source ? new URL(source.src).host : null
  } catch {
    return null
  }
}
