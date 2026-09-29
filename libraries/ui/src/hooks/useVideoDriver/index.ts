import { useCallback, useEffect, useRef } from 'react'
import { useStore } from 'react-redux'

import { useAppDispatch } from '../useAppDispatch'
import { useAppSelector } from '../useAppSelector'
import { destroyEngine, engineIds, ensureEngine, getEngine } from '../../lib/videoEngine'
import { probeCanPlay } from '../../components/features/VideoPlayer/canPlay'
import { cinemaHistoryApi, useUpsertCinemaHistoryEntryMutation } from '../../store/apis/cinemaHistory'
import { videoActions, videoSelectors } from '../../store/slices/video'
import { PROGRESS_REPORT_INTERVAL_MS, STORE_KEY, VIDEO_STATUS } from '../../store/slices/video/constants'

import type { VideoPlayerState, VideoSliceState } from '../../store/slices/video'

import useVideoMediaSession from './useVideoMediaSession'

type ProgressReason = 'interval' | 'pause' | 'seek' | 'ended' | 'close' | 'unload'

// The reports that end a viewing, after which the history shelves catch up
const ENDING_REASONS: ProgressReason[] = ['ended', 'close', 'unload']

const sourceOf = (player?: VideoPlayerState) => player?.sources[player.currentIndex]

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
        dispatch(videoActions.next({ playerId }))
      },
      onError: (message) => dispatch(videoActions.reportError({ playerId, message })),
    })
  }, [dispatch, livePlayer, reportProgress])

  // Applies one player's state to its engine, given what was applied last time
  const apply = useCallback((player: VideoPlayerState, previous?: VideoPlayerState) => {
    const isNew = !getEngine(player.id) || !previous
    const engine = ensureEngine(player.id)
    const source = sourceOf(player)
    const sourceChanged = isNew || sourceOf(previous)?.src !== source?.src

    if (isNew) {
      bindHandlers(player.id)
    }

    engine.setVolume(player.volume)
    engine.setMuted(player.muted)
    engine.setRate(player.rate)

    if (sourceChanged) {
      if (!source) {
        engine.unload()

        return
      }

      // A file this browser cannot decode never reaches the element
      if (probeCanPlay(source) === 'no') {
        engine.unload()

        if (player.status !== VIDEO_STATUS.UNPLAYABLE) {
          dispatch(videoActions.reportStatus({ playerId: player.id, status: VIDEO_STATUS.UNPLAYABLE }))
        }

        return
      }

      engine.load(source, player.positionSeconds)
    } else if (player.seekRequestId !== previous?.seekRequestId) {
      engine.seek(player.positionSeconds)
      reportProgress(player, 'seek')
    }

    engine.setSubtitle(player.selectedSubtitleId)

    if (player.status === VIDEO_STATUS.PLAYING) {
      engine.play()
    } else if (PAUSED_STATUSES.includes(player.status)) {
      engine.pause()

      if (previous?.status === VIDEO_STATUS.PLAYING) {
        reportProgress(player, 'pause')
      }
    }
  }, [bindHandlers, dispatch, reportProgress])

  useEffect(() => {
    const previous = appliedRef.current

    Object.values(players).forEach((player) => apply(player, previous[player.id]))

    Object.values(previous).forEach((player) => {
      if (!players[player.id]) {
        reportProgress(player, 'close')
      }
    })

    // Engines a view created for a player that has since gone, as well as the ones just closed
    engineIds().forEach((playerId) => {
      if (!players[playerId]) {
        destroyEngine(playerId)
      }
    })

    appliedRef.current = players
  }, [players, apply, reportProgress])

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
