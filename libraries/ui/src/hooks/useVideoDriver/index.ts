import { useCallback, useEffect, useRef } from 'react'
import { useStore } from 'react-redux'

import { useAppDispatch } from '../useAppDispatch'
import { useAppSelector } from '../useAppSelector'
import { endPlaybackSession, playbackUrl, requestPlayback } from '../../lib/playback'
import { destroyEngine, engineIds, ensureEngine, getEngine } from '../../lib/videoEngine'
import { probeCanPlay } from '../../components/features/VideoPlayer/canPlay'
import { cinemaHistoryApi, useUpsertCinemaHistoryEntryMutation } from '../../store/apis/cinemaHistory'
import { videoActions, videoSelectors } from '../../store/slices/video'
import { PROGRESS_REPORT_INTERVAL_MS, STORE_KEY, VIDEO_STATUS } from '../../store/slices/video/constants'

import type { VideoSource } from '../../components/features/VideoPlayer/types'
import type { PlaybackAnswer } from '../../lib/playback'
import type { VideoPlayerState, VideoSliceState } from '../../store/slices/video'

import useVideoMediaSession from './useVideoMediaSession'

type ProgressReason = 'interval' | 'pause' | 'seek' | 'ended' | 'close' | 'unload'

// The reports that end a viewing, after which the history shelves catch up
const ENDING_REASONS: ProgressReason[] = ['ended', 'close', 'unload']

const sourceOf = (player?: VideoPlayerState) => player?.sources[player.currentIndex]

/* The server ends a conversion that goes two minutes without a request, which a pause brings on. A
   player resumed after this long asks for a new one rather than play into the end of the old. */
const CONVERSION_IDLE_MS = 110_000

// One player's conversion: the request that made it, its session once the server has answered, and when it was last paused
type Conversion = { request: number, sessionPath: string | null, pending: boolean, pausedAt: number | null }

// The statuses that leave the element paused. Buffering is not one of them: it is a report, not an order
const PAUSED_STATUSES: string[] = [VIDEO_STATUS.PAUSED, VIDEO_STATUS.ENDED, VIDEO_STATUS.ERROR, VIDEO_STATUS.UNPLAYABLE]

/**
 * The connector between the store, where every player's playback state lives, and the engines that
 * play it. It does for video what useHowler does for music: one engine per player, created, driven
 * and destroyed from the store, so that playback is independent of whichever views are showing it.
 *
 * The store is the only source of instructions. Controls, keypresses, media keys and, later, remotes
 * and theaters all dispatch commands; this hook applies the difference between what it last applied
 * and what the store now says. What the element does on its own comes back as report actions.
 *
 * Watch history is reported from here rather than from a view, so it keeps being saved when no
 * view is on screen. Mount exactly one, and never unmount it.
 */
export default function useVideoDriver() {
  const dispatch = useAppDispatch()
  const store = useStore()
  const players = useAppSelector(videoSelectors.players)
  const appliedRef = useRef<Record<string, VideoPlayerState>>({})
  const conversions = useRef<Record<string, Conversion>>({})
  const requests = useRef(0)
  // Players whose video has just ended, so the move to the next one doesn't save the end twice
  const ended = useRef(new Set<string>())
  const [upsertHistory] = useUpsertCinemaHistoryEntryMutation()

  // The store as it is now, for engine callbacks that outlive the render they were made in
  const livePlayer = useCallback((playerId: string): VideoPlayerState | undefined => (
    (store.getState() as { [STORE_KEY]: VideoSliceState })[STORE_KEY].players[playerId]
  ), [store])

  const reportProgress = useCallback((player: VideoPlayerState | undefined, reason: ProgressReason) => {
    const engine = player ? getEngine(player.id) : undefined
    const source = sourceOf(player)

    if (!player || !engine || !source || engine.currentSource?.src !== source.src) {
      return
    }

    const seconds = engine.getPosition()

    if (reason !== 'close' && reason !== 'unload') {
      dispatch(videoActions.reportPosition({ playerId: player.id, seconds }))
    }

    // A kiosk is one account shared by every visitor, so nobody's viewing is kept
    const kioskMode = (store.getState() as { app?: { kioskMode?: boolean } }).app?.kioskMode

    if (!source.queueItemId || kioskMode) {
      return
    }

    const saved = upsertHistory({ queueItemId: source.queueItemId, videoId: source.videoId, seconds })

    // The shelves sit out the reports that stream in while something plays, and catch up once when a viewing ends
    if (ENDING_REASONS.includes(reason)) {
      saved.then(() => dispatch(cinemaHistoryApi.util.invalidateTags(['CinemaHistory', 'CinemaWatchState'])))
    }
  }, [dispatch, store, upsertHistory])

  const bindHandlers = useCallback((playerId: string) => {
    ensureEngine(playerId).setHandlers({
      onPausedExternally: () => dispatch(videoActions.reportStatus({ playerId, status: VIDEO_STATUS.PAUSED })),
      onPlayRefused: () => dispatch(videoActions.reportStatus({ playerId, status: VIDEO_STATUS.PAUSED })),
      onBuffering: (buffering) => {
        if (livePlayer(playerId)?.buffering !== buffering) {
          dispatch(videoActions.reportBuffering({ playerId, buffering }))
        }
      },
      onDuration: (seconds) => dispatch(videoActions.reportDuration({ playerId, seconds })),
      onEnded: () => {
        reportProgress(livePlayer(playerId), 'ended')
        ended.current.add(playerId)
        dispatch(videoActions.next({ playerId }))
      },
      onError: (message) => dispatch(videoActions.reportError({ playerId, message })),
    })
  }, [dispatch, livePlayer, reportProgress])

  const endConversion = useCallback((playerId: string) => {
    const sessionPath = conversions.current[playerId]?.sessionPath

    delete conversions.current[playerId]

    if (sessionPath) {
      void endPlaybackSession(sessionPath)
    }
  }, [])

  /* Asks the server how to play a source this browser can't play as a file, and plays its answer:
     a conversion as an HLS stream, or nothing with the server's reason. Only the latest request for
     a player counts; an answer that comes back to a player that has moved on has its session ended. */
  const convert = useCallback(async (playerId: string, source: VideoSource, at: number) => {
    endConversion(playerId)

    const request = (requests.current += 1)
    const superseded = () => conversions.current[playerId]?.request !== request || sourceOf(livePlayer(playerId))?.src !== source.src

    conversions.current[playerId] = { request, sessionPath: null, pending: true, pausedAt: null }
    dispatch(videoActions.reportBuffering({ playerId, buffering: true }))

    let answer: PlaybackAnswer

    try {
      answer = await requestPlayback(source.videoId, { playerId, startSeconds: at })
    } catch (error) {
      if (!superseded()) {
        const status = (error as { status?: unknown } | null)?.status

        conversions.current[playerId].pending = false
        dispatch(videoActions.reportError({ playerId, message: `playback request failed${typeof status === 'number' ? ` ${status}` : ''}` }))
      }

      return
    }

    const engine = getEngine(playerId)
    const live = livePlayer(playerId)

    if (superseded() || !engine || !live) {
      if (answer.session) {
        void endPlaybackSession(answer.session.path)
      }

      return
    }

    const conversion = conversions.current[playerId]

    conversion.pending = false

    if (answer.method === 'none' || !answer.path) {
      dispatch(videoActions.reportUnplayable({ playerId, reason: answer.reason ?? '' }))

      return
    }

    if (answer.method === 'direct') {
      // The server read this browser's profile as playing the file. The element has the last word
      engine.load(source, at)
    } else {
      conversion.sessionPath = answer.session?.path ?? null
      dispatch(videoActions.reportStream({
        playerId,
        stream: { method: answer.method, reason: answer.reason, sessionPath: answer.session?.path ?? '' },
      }))
      engine.load(source, at, playbackUrl(answer.path))
    }

    engine.setSubtitle(live.selectedSubtitleId)

    if (live.status === VIDEO_STATUS.PLAYING) {
      engine.play()
    }
  }, [dispatch, endConversion, livePlayer])

  // Applies one player's state to its engine, given what was applied last time
  const apply = useCallback((player: VideoPlayerState, previous?: VideoPlayerState) => {
    const isNew = !getEngine(player.id) || !previous
    const engine = ensureEngine(player.id)
    const source = sourceOf(player)
    const sourceChanged = isNew || sourceOf(previous)?.src !== source?.src
    const justEnded = ended.current.delete(player.id)

    if (isNew) {
      bindHandlers(player.id)
    }

    engine.setVolume(player.volume)
    engine.setMuted(player.muted)
    engine.setRate(player.rate)

    if (sourceChanged) {
      // A viewer who moves on part-way leaves the video where it was, before the element lets go of it
      if (previous && !justEnded) {
        reportProgress(previous, 'close')
      }

      if (!source) {
        endConversion(player.id)
        engine.unload()

        return
      }

      // A file this browser cannot decode never reaches the element
      if (probeCanPlay(source) === 'no') {
        engine.unload()

        if (source.convertible) {
          void convert(player.id, source, player.positionSeconds)

          return
        }

        endConversion(player.id)

        if (player.status !== VIDEO_STATUS.UNPLAYABLE) {
          dispatch(videoActions.reportStatus({ playerId: player.id, status: VIDEO_STATUS.UNPLAYABLE }))
        }

        return
      }

      endConversion(player.id)
      engine.load(source, player.positionSeconds)
    } else if (player.seekRequestId !== previous?.seekRequestId) {
      engine.seek(player.positionSeconds)
      reportProgress(player, 'seek')
    }

    engine.setSubtitle(player.selectedSubtitleId)

    const conversion = conversions.current[player.id]

    if (player.status === VIDEO_STATUS.PLAYING) {
      const pausedAt = conversion?.pausedAt

      if (conversion) {
        conversion.pausedAt = null
      }

      if (source && conversion?.sessionPath && pausedAt && Date.now() - pausedAt > CONVERSION_IDLE_MS) {
        void convert(player.id, source, engine.getPosition())
      } else if (!conversion?.pending) {
        engine.play()
      }
    } else if (PAUSED_STATUSES.includes(player.status)) {
      engine.pause()

      if (previous?.status === VIDEO_STATUS.PLAYING) {
        reportProgress(player, 'pause')

        if (conversion) {
          conversion.pausedAt = Date.now()
        }
      }
    }
  }, [bindHandlers, convert, dispatch, endConversion, reportProgress])

  useEffect(() => {
    const previous = appliedRef.current

    Object.values(players).forEach((player) => apply(player, previous[player.id]))

    Object.values(previous).forEach((player) => {
      if (!players[player.id]) {
        reportProgress(player, 'close')
        endConversion(player.id)
      }
    })

    // Engines a view created for a player that has since gone, as well as the ones just closed
    engineIds().forEach((playerId) => {
      if (!players[playerId]) {
        destroyEngine(playerId)
      }
    })

    appliedRef.current = players
  }, [players, apply, endConversion, reportProgress])

  useEffect(() => {
    const interval = setInterval(() => {
      Object.values(appliedRef.current)
        .filter((player) => player.status === VIDEO_STATUS.PLAYING)
        .forEach((player) => reportProgress(livePlayer(player.id), 'interval'))
    }, PROGRESS_REPORT_INTERVAL_MS)

    return () => clearInterval(interval)
  }, [livePlayer, reportProgress])

  // The tab going away, where React's cleanup is not guaranteed to run
  useEffect(() => {
    const onPageHide = () => {
      Object.values(appliedRef.current).forEach((player) => reportProgress(livePlayer(player.id), 'unload'))
    }

    window.addEventListener('pagehide', onPageHide)

    return () => window.removeEventListener('pagehide', onPageHide)
  }, [livePlayer, reportProgress])

  useVideoMediaSession()
}
