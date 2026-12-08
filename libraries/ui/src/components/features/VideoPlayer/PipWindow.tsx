import { memo, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import clsx from 'clsx'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { useStrings } from '../../../hooks/useStrings'
import { videoActions, videoSelectors } from '../../../store/slices/video'
import { PRESENTATION } from '../../../store/slices/video/constants'

import VideoPlayer from './VideoPlayer'
import { innerCorner, placementFor, rectFor, resizeRect } from './pipGeometry'
import i18n from './i18n'

import type { PipCorner } from '../../../store/slices/video/constants'
import type { Rect, Viewport } from './pipGeometry'

type PipWindowProps = {
  playerId: string,
  viewport: Viewport,
  freeform: boolean,
  // How many windows before this one share its corner
  cascade: number,
  zIndex: number,
  isFront: boolean,
}

// How far the pointer has to travel before a press on the window becomes a drag instead of a click
const DRAG_THRESHOLD = 4

type Gesture = {
  kind: 'drag' | 'resize',
  pointerId: number,
  startX: number,
  startY: number,
  startRect: Rect,
  handle: PipCorner,
  moved: boolean,
}

// Presses on these are the controls' own, and never start a drag
const INTERACTIVE = 'button, input, select, textarea, a, [role="menu"], .video-player-controls'

/**
 * A floating window around one player. It is dragged by anywhere that is not a control, and when
 * it is let go it jumps to the nearest corner of the screen, unless freeform windows are switched
 * on. It is resized from the corner facing the middle of the screen, which keeps it in its corner.
 * Fullscreen is this same window asking the browser for the whole screen.
 */
const PipWindow = ({ playerId, viewport, freeform, cascade, zIndex, isFront }: PipWindowProps) => {
  const t = useStrings(i18n)
  const dispatch = useAppDispatch()
  const player = useAppSelector((state) => videoSelectors.player(state, playerId))
  const windowRef = useRef<HTMLDivElement>(null)
  const gestureRef = useRef<Gesture | null>(null)
  const suppressClickRef = useRef(false)
  // Fullscreen is granted asynchronously, so a replayed effect would otherwise ask a second time
  const fullscreenPendingRef = useRef(false)
  const [liveRect, setLiveRect] = useState<Rect | null>(null)
  const [gestureKind, setGestureKind] = useState<Gesture['kind'] | null>(null)

  const presentation = player?.presentation

  /* Fullscreen is the browser's, not ours, so the store asks for it and then follows whatever the
     browser actually did - including the viewer pressing Esc behind our back. */
  useEffect(() => {
    const frame = windowRef.current

    if (!frame) {
      return
    }

    if (presentation === PRESENTATION.FULLSCREEN && document.fullscreenElement !== frame) {
      if (fullscreenPendingRef.current || !frame.requestFullscreen) {
        return
      }

      fullscreenPendingRef.current = true
      frame.requestFullscreen()
        .catch(() => {
          dispatch(videoActions.setPresentation({ playerId, presentation: PRESENTATION.PIP }))
        })
        .finally(() => {
          fullscreenPendingRef.current = false
        })
    } else if (presentation !== PRESENTATION.FULLSCREEN && document.fullscreenElement === frame) {
      document.exitFullscreen?.().catch(() => undefined)
    }
  }, [dispatch, playerId, presentation])

  useEffect(() => {
    const onFullscreenChange = () => {
      if (document.fullscreenElement !== windowRef.current && presentation === PRESENTATION.FULLSCREEN) {
        dispatch(videoActions.setPresentation({ playerId, presentation: PRESENTATION.PIP }))
      }
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)

    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [dispatch, playerId, presentation])

  if (!player) {
    return null
  }

  const source = player.sources[player.currentIndex]
  const isFullscreen = player.presentation === PRESENTATION.FULLSCREEN
  const rect = liveRect ?? rectFor(player.pip, viewport, freeform, cascade)
  const handle = innerCorner(rect, viewport)

  const begin = (event: ReactPointerEvent, kind: Gesture['kind']) => {
    if (event.button !== 0 || isFullscreen) {
      return
    }

    gestureRef.current = {
      kind,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRect: rect,
      handle,
      moved: false,
    }

    windowRef.current?.setPointerCapture(event.pointerId)
  }

  const onPointerDown = (event: ReactPointerEvent) => {
    if (!isFront) {
      dispatch(videoActions.focus({ playerId }))
    }

    if (!(event.target as HTMLElement).closest(INTERACTIVE)) {
      begin(event, 'drag')
    }
  }

  const onPointerMove = (event: ReactPointerEvent) => {
    const gesture = gestureRef.current

    if (!gesture || gesture.pointerId !== event.pointerId) {
      return
    }

    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY

    if (!gesture.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) {
      return
    }

    if (!gesture.moved) {
      gesture.moved = true
      setGestureKind(gesture.kind)
    }

    if (gesture.kind === 'resize') {
      setLiveRect(resizeRect(gesture.startRect, gesture.handle, dx, dy, viewport))

      return
    }

    const { startRect } = gesture

    setLiveRect({
      ...startRect,
      left: Math.min(Math.max(startRect.left + dx, 0), viewport.width - startRect.width),
      top: Math.min(Math.max(startRect.top + dy, 0), viewport.height - startRect.height),
    })
  }

  const onPointerUp = (event: ReactPointerEvent) => {
    const gesture = gestureRef.current

    if (!gesture || gesture.pointerId !== event.pointerId) {
      return
    }

    gestureRef.current = null
    windowRef.current?.releasePointerCapture?.(event.pointerId)

    if (gesture.moved && liveRect) {
      /* The click that ends a drag lands on whatever is under the pointer, which is usually the
         film, and would pause it. */
      suppressClickRef.current = true
      dispatch(videoActions.place({ playerId, placement: placementFor(liveRect, viewport, freeform) }))
    }

    setLiveRect(null)
    setGestureKind(null)
  }

  return (
    <div
      ref={windowRef}
      className={clsx('pip-window', {
        front: isFront,
        fullscreen: isFullscreen,
        dragging: gestureKind === 'drag',
        resizing: gestureKind === 'resize',
      })}
      style={isFullscreen ? undefined : { left: rect.left, top: rect.top, width: rect.width, height: rect.height, zIndex }}
      data-player-id={playerId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(event) => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false
          event.stopPropagation()
          event.preventDefault()
        }
      }}
    >
      <VideoPlayer playerId={playerId} variant="pip" />

      <header className="pip-window-titlebar">
        <div className="titles">
          <p className="title">{source?.title}</p>
          {!!source?.subtitle && <p className="subtitle">{source.subtitle}</p>}
        </div>

        {player.sources.length > 1 && (
          <p className="counter">{t('counter', { index: player.currentIndex + 1, total: player.sources.length })}</p>
        )}

        <button
          type="button"
          className="video-player-button"
          title={t('controls.close')}
          aria-label={t('controls.close')}
          onClick={() => dispatch(videoActions.close({ playerId }))}
        >
          <i className="fas fa-times" />
        </button>
      </header>

      {!isFullscreen && (
        <div
          className={clsx('pip-window-resize', `corner-${handle}`)}
          title={t('controls.resize')}
          onPointerDown={(event) => {
            event.stopPropagation()

            if (!isFront) {
              dispatch(videoActions.focus({ playerId }))
            }

            begin(event, 'resize')
          }}
        />
      )}
    </div>
  )
}

export default memo(PipWindow)
