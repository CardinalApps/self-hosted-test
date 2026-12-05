import { useEffect, useState } from 'react'
import type { Howl } from 'howler'

import { getHowl } from '../../../../hooks/useHowler'

export type PlaybackProgress = {
  seconds: number,
  buffered: number,
  duration: number,
}

const POLL_MS = 250

// How far the stream has buffered around the playhead, else the end of the last range.
const bufferedEnd = (howl: Howl): number | undefined => {
  try {
    const audioEl = (howl as unknown as { _sounds?: Array<{ _node?: HTMLAudioElement }> })._sounds?.[0]?._node
    const ranges = audioEl?.buffered
    if (!ranges?.length) {
      return undefined
    }
    const currentTime = audioEl.currentTime ?? 0
    for (let i = 0; i < ranges.length; i++) {
      if (currentTime >= ranges.start(i) && currentTime <= ranges.end(i)) {
        return ranges.end(i)
      }
    }

    return ranges.end(ranges.length - 1)
  } catch {
    // The ranges can change between the length check and the read.
    return undefined
  }
}

/**
 * The playhead, the buffered end and the duration of a player's stream, read from its Howl every
 * 250 ms. The Howl is looked up on every tick, so a stream rebuilt for a fresh token or a new
 * origin is followed. Until the stream knows its length, `fallbackDuration` (the track's) stands in.
 */
export const usePlaybackProgress = (playerId?: string, trackId?: string, fallbackDuration = 0): PlaybackProgress => {
  const [progress, setProgress] = useState<PlaybackProgress>({ seconds: 0, buffered: 0, duration: 0 })

  useEffect(() => {
    if (!playerId) {
      return undefined
    }

    const tick = () => {
      const howl = getHowl(playerId) as Howl | undefined
      if (!howl) {
        return
      }
      const seek = howl.seek()
      const seconds = typeof seek === 'number' ? seek : 0
      const duration = howl.duration()

      setProgress((was) => {
        const buffered = bufferedEnd(howl) ?? was.buffered
        const length = Number.isFinite(duration) && duration > 0 ? duration : 0

        return was.seconds === seconds && was.buffered === buffered && was.duration === length
          ? was
          : { seconds, buffered, duration: length }
      })
    }

    setProgress({ seconds: 0, buffered: 0, duration: 0 })
    tick()
    const interval = setInterval(tick, POLL_MS)

    return () => clearInterval(interval)
  }, [playerId, trackId])

  return {
    ...progress,
    duration: progress.duration || fallbackDuration,
  }
}
