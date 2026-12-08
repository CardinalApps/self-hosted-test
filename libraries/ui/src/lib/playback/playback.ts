import mediaServerAPI from '../mediaServer/mediaServerAPI'
import { MEDIA_SERVER_HOST, isRelayedConnection } from '../../../env'

import { browserDeviceProfile } from './deviceProfile'

export type PlaybackMethod = 'direct' | 'remux' | 'audio' | 'full' | 'none'

// The Media Server's answer to "how do I play this?": the parts of it the player reads.
export type PlaybackAnswer = {
  method: PlaybackMethod,
  // One line for a person: "Converting Dolby Digital Plus 5.1 audio to AAC stereo".
  reason: string,
  // Relative to /api/v1. An HLS master playlist for anything but `direct`; null for `none`.
  path: string | null,
  session: { id: string, path: string } | null,
}

export type PlaybackRequest = {
  // One player has one conversion at a time: asking again for the same player ends its last one.
  playerId: string,
  startSeconds?: number,
}

// Away from the server's own network, the stream is held to what a home upload link carries, as the TV's is.
const RELAY_MAX_BITRATE = 8_000_000

// Asks the server how to play a video this browser can't play as a file. It starts the conversion.
export const requestPlayback = (videoId: string, { playerId, startSeconds = 0 }: PlaybackRequest): Promise<PlaybackAnswer> => (
  mediaServerAPI<PlaybackAnswer>(`/cinema/videos/${encodeURIComponent(videoId)}/playback`, 'POST', {
    body: {
      playerId,
      startSeconds: Math.max(0, Math.floor(startSeconds)),
      device: browserDeviceProfile(),
      ...(isRelayedConnection() && { maxBitrate: RELAY_MAX_BITRATE }),
    },
  })
)

// For when the viewer leaves. A session nobody ends is gone after two idle minutes anyway.
export const endPlaybackSession = (sessionPath: string): Promise<void> => (
  mediaServerAPI<Response>(sessionPath, 'DELETE', { returnRaw: true, sendJWT: false }).then(() => {}, () => {})
)

// Whether a conversion is still there: the server ends one that goes two minutes without a request.
export const playbackSessionAlive = async (sessionPath: string): Promise<boolean> => {
  try {
    const res = await mediaServerAPI<Response>(`${sessionPath}/master.m3u8`, 'GET', { returnRaw: true, sendJWT: false })

    void res.body?.cancel().catch(() => {})

    return res.status !== 404
  } catch {
    return true
  }
}

// The address of a path the answer gave.
export const playbackUrl = (path: string): string => `${MEDIA_SERVER_HOST}/api/v1${path}`
