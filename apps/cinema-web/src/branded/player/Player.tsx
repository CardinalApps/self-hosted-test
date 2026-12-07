import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useStore } from 'react-redux'
import { v4 as uuid } from 'uuid'
import { PauseAfterChip } from '@cardinalapps/ui/players/PauseAfterChip'
import { PlayerChrome, PlayerSpinner } from '@cardinalapps/ui/players/PlayerChrome'
import { PlayerError } from '@cardinalapps/ui/players/PlayerError'
import { SubtitleView } from '@cardinalapps/ui/players/SubtitleView'
import { UpNext } from '@cardinalapps/ui/players/UpNext'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { playbackSessionAlive } from '@cardinalapps/ui/src/lib/playback'
import { ensureEngine, getEngine, useVideoBufferedEnd, useVideoPosition } from '@cardinalapps/ui/src/lib/videoEngine'
import { STORE_KEY, VIDEO_STATUS, videoActions, videoSelectors } from '@cardinalapps/ui/src/store/slices/video'
import type { VideoPlayerState, VideoSliceState } from '@cardinalapps/ui/src/store/slices/video'

import PlayerOptions from './PlayerOptions'
import type { SheetId } from './PlayerOptions'
import { isEpisodeSource, hostOf, probeSource, refreshSource } from './sources'
import useSubtitleCues from './useSubtitleCues'
import usePlay from './usePlay'
import { playMeta } from './runMeta'
import strings from './i18n'

type Problem = { title: string, body: string, retry: boolean }

const TRANSPORT_MS = 5000
const SEEK_COMMIT_MS = 700
// The legacy web player's steps, which Brian kept over the TV's (W18).
const SEEK_KEY_SECONDS = 10
const SEEK_ARROW_SECONDS = 5
const SEEK_SHIFT_ARROW_SECONDS = 30
const UP_NEXT_AT = 20
const UP_NEXT_HIDE_ABOVE = 25
const UP_NEXT_COUNTDOWN = 10
const STALL_MS = 12_000
const NETWORK_RETRY_MS = 2000
const NETWORK_RETRIES = 2
const REBUILDS = 3
const REBUILD_WINDOW_MS = 120_000
const AUTH_REBUILD_MS = 60_000

const MEDIA_ERR_NETWORK = 2
const MEDIA_ERR_DECODE = 3

type PlayerProps = {
  playerId: string,
  onClose: () => void,
  // The player's layer: where the Options popout is drawn, and what goes full screen.
  root: HTMLDivElement | null,
}

const livePlayer = (state: unknown, playerId: string): VideoPlayerState | undefined => (
  (state as { [STORE_KEY]: VideoSliceState })[STORE_KEY].players[playerId]
)

/*
  The full-viewport player over the video store's player: the picture, the transport, Up Next and
  the pause-after chip, subtitles drawn as the TV draws them, the Options popout, the error screen
  with its recovery, and the keys. The driver plays and writes history; this only asks, through the
  store's commands.
*/
const Player = ({ playerId, onClose, root }: PlayerProps) => {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const store = useStore()
  const play = usePlay()
  const player = useAppSelector((state) => videoSelectors.player(state, playerId))
  const position = useVideoPosition(playerId)
  const buffered = useVideoBufferedEnd(playerId)
  const screen = useRef<HTMLDivElement>(null)
  const [element, setElement] = useState<HTMLVideoElement | null>(null)
  const [ready, setReady] = useState(false)
  const [awake, setAwake] = useState(true)
  const [scrubbing, setScrubbing] = useState(false)
  const [nudged, setNudged] = useState<number | null>(null)
  const [sheet, setSheet] = useState<SheetId | null>(null)
  const [optionsButton, setOptionsButton] = useState<HTMLButtonElement | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [diagnosing, setDiagnosing] = useState(false)
  const [upNext, setUpNext] = useState<number | null>(null)
  const [pauseAfter, setPauseAfter] = useState(false)
  const [keptWatching, setKeptWatching] = useState(false)

  const sleep = useRef<ReturnType<typeof setTimeout> | null>(null)
  const commit = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pointer = useRef('mouse')
  const recovery = useRef({ queueId: undefined as string | null | undefined, netRetries: 0, rebuilds: [] as number[], lastAuth: 0 })

  const source = player?.sources[player.currentIndex]
  const next = player?.sources[player.currentIndex + 1]
  const status = player?.status
  const paused = status !== VIDEO_STATUS.PLAYING
  const duration = player?.durationSeconds || source?.durationSeconds || 0
  const title = source?.title ?? ''
  const cues = useSubtitleCues(source?.videoId, player?.selectedSubtitleId ?? null, position)
  const nextIsEpisode = isEpisodeSource(source) && isEpisodeSource(next)
  const rate = player?.rate ?? 1

  // A new run starts its recovery afresh; a rebuild of the same queue keeps counting.
  if (player && recovery.current.queueId !== player.queueId) {
    recovery.current = { queueId: player.queueId, netRetries: 0, rebuilds: [], lastAuth: 0 }
  }

  useLayoutEffect(() => {
    const engine = ensureEngine(playerId)

    if (screen.current) {
      engine.adopt(screen.current)
    }
    setElement(engine.element)

    return () => engine.park()
  }, [playerId])

  useEffect(() => {
    if (!element) {
      return undefined
    }

    const update = () => setReady(element.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA)
    const events = ['loadstart', 'loadeddata', 'canplay', 'playing', 'waiting', 'emptied', 'seeking', 'seeked']

    update()
    events.forEach((name) => element.addEventListener(name, update))

    return () => events.forEach((name) => element.removeEventListener(name, update))
  }, [element])

  const wake = useCallback((ms = TRANSPORT_MS) => {
    setAwake(true)

    if (sleep.current) {
      clearTimeout(sleep.current)
    }

    sleep.current = setTimeout(() => setAwake(false), ms)
  }, [])

  useEffect(() => {
    wake()

    return () => {
      if (sleep.current) clearTimeout(sleep.current)
      if (commit.current) clearTimeout(commit.current)
    }
  }, [wake])

  const close = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    }

    onClose()
  }, [onClose])

  // --- Recovery ---

  const rebuild = useCallback((at: number, why?: Problem) => {
    const current = livePlayer(store.getState(), playerId)

    if (!current) {
      return
    }

    const now = Date.now()
    const counts = recovery.current

    counts.rebuilds = counts.rebuilds.filter((time) => now - time < REBUILD_WINDOW_MS)

    if (counts.rebuilds.length >= REBUILDS) {
      setDiagnosing(false)
      setProblem(why ?? { title: t('error.repeat.title', { title: current.sources[current.currentIndex]?.title ?? t('error.this-video') }), body: t('error.repeat.body'), retry: true })

      return
    }

    counts.rebuilds.push(now)
    setProblem(null)
    setDiagnosing(false)

    const sources = current.sources.map((each, index) => refreshSource(
      index === current.currentIndex ? { ...each, resumeAtSeconds: at } : each,
    ))

    dispatch(videoActions.close({ playerId: current.id }))
    dispatch(videoActions.open({ playerId: uuid(), queueId: current.queueId, sources, startIndex: current.currentIndex, autoplay: true }))
  }, [dispatch, playerId, store, t])

  const lostConnection = useCallback((at: number) => {
    const counts = recovery.current

    if (counts.netRetries < NETWORK_RETRIES) {
      counts.netRetries += 1
      setDiagnosing(true)
      setTimeout(() => rebuild(at), NETWORK_RETRY_MS)

      return
    }

    setDiagnosing(false)
    setProblem({ title: t('error.network.title'), body: t('error.network.body', { host: hostOf(source) ?? t('error.this-video') }), retry: true })
  }, [rebuild, source, t])

  useEffect(() => {
    if (!source || (status !== VIDEO_STATUS.ERROR && status !== VIDEO_STATUS.UNPLAYABLE)) {
      return undefined
    }

    if (status === VIDEO_STATUS.UNPLAYABLE) {
      const facts = [source.mimeType, source.codecString].filter(Boolean).join(' · ')
      // The server's own reason, where it was asked and couldn't convert the file either.
      const reason = livePlayer(store.getState(), playerId)?.lastError

      setProblem({ title: t('error.unplayable.title', { title: source.title }), body: [t('error.unplayable.reason'), reason, facts].filter(Boolean).join('\n'), retry: true })

      return undefined
    }

    let live = true
    const at = livePlayer(store.getState(), playerId)?.positionSeconds ?? 0
    const code = getEngine(playerId)?.element.error?.code
    const message = livePlayer(store.getState(), playerId)?.lastError ?? ''
    const sessionPath = livePlayer(store.getState(), playerId)?.stream?.sessionPath

    setDiagnosing(true)

    void (async () => {
      // A conversion the server has ended (it idles out) is asked for again, where this one stopped.
      if (sessionPath && !(await playbackSessionAlive(sessionPath))) {
        if (live) {
          rebuild(at)
        }

        return
      }

      const answer = code === MEDIA_ERR_DECODE ? 200 : await probeSource(source)

      if (!live) {
        return
      }

      if (answer === 0 || (answer < 400 && code === MEDIA_ERR_NETWORK)) {
        lostConnection(at)

        return
      }

      setDiagnosing(false)

      if (answer === 401 || answer === 410) {
        if (Date.now() - recovery.current.lastAuth > AUTH_REBUILD_MS) {
          recovery.current.lastAuth = Date.now()
          rebuild(at)
        } else {
          setProblem({ title: t('error.auth.title'), body: t('error.auth.body'), retry: true })
        }

        return
      }

      if (answer >= 400) {
        setProblem({ title: t('error.http.title'), body: t('error.http.body', { status: answer, title: source.title }), retry: true })

        return
      }

      const facts = [source.mimeType, source.codecString].filter(Boolean).join(' · ')

      setProblem({ title: t('error.decode.title'), body: [t('error.decode.body', { message }), facts].filter(Boolean).join('\n'), retry: true })
    })()

    return () => {
      live = false
    }
  }, [status, source, playerId, store, rebuild, lostConnection, t])

  // A stall: buffering while playing, with the picture not moving for 12 s, is a lost connection.
  useEffect(() => {
    let since: { at: number, position: number } | null = null

    const check = setInterval(() => {
      const current = livePlayer(store.getState(), playerId)
      const now = getEngine(playerId)?.getPosition() ?? 0

      if (!current || current.status !== VIDEO_STATUS.PLAYING) {
        since = null

        return
      }

      if (!since || Math.abs(now - since.position) > 0.05) {
        if (since && !current.buffering) {
          recovery.current.netRetries = 0
        }
        since = { at: Date.now(), position: now }

        return
      }

      if (current.buffering && Date.now() - since.at > STALL_MS) {
        since = null
        lostConnection(now)
      }
    }, 1000)

    return () => clearInterval(check)
  }, [playerId, store, lostConnection])

  const retry = () => {
    recovery.current.netRetries = 0
    recovery.current.rebuilds = []
    rebuild(livePlayer(store.getState(), playerId)?.positionSeconds ?? 0)
  }

  // --- Commands ---

  const from = () => getEngine(playerId)?.getPosition() ?? position

  const togglePlay = useCallback(() => {
    dispatch(videoActions.togglePlay({ playerId }))
    wake()
  }, [dispatch, playerId, wake])

  const seekTo = useCallback((seconds: number) => {
    const end = duration > 0 ? Math.max(0, duration - 1) : seconds

    dispatch(videoActions.seekTo({ playerId, seconds: Math.max(0, Math.min(seconds, end)) }))
  }, [dispatch, duration, playerId])

  // The remote's skips gather for 700 ms and seek once, so pressing on doesn't seek each time.
  const nudge = useCallback((delta: number) => {
    setNudged((was) => {
      const base = was ?? getEngine(playerId)?.getPosition() ?? 0
      const target = Math.max(0, Math.min(base + delta, Math.max(0, duration - 1)))

      if (commit.current) {
        clearTimeout(commit.current)
      }
      commit.current = setTimeout(() => {
        setNudged(null)
        seekTo(target)
      }, SEEK_COMMIT_MS)

      return target
    })
    wake()
  }, [duration, playerId, seekTo, wake])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    } else {
      void root?.requestFullscreen?.().catch(() => {})
    }
  }, [root])

  useEffect(() => {
    const update = () => setFullscreen(!!document.fullscreenElement)

    document.addEventListener('fullscreenchange', update)

    return () => document.removeEventListener('fullscreenchange', update)
  }, [])

  const toggleMute = useCallback(() => {
    const current = livePlayer(store.getState(), playerId)

    if (current) {
      dispatch(current.muted || current.volume <= 0
        ? videoActions.setVolume({ playerId, volume: current.volume > 0 ? current.volume : 1 })
        : videoActions.setMuted({ playerId, muted: true }))
    }
  }, [dispatch, playerId, store])

  // --- Up Next ---

  const playNow = useCallback(() => {
    setUpNext(null)
    dispatch(videoActions.next({ playerId }))
  }, [dispatch, playerId])

  const keepWatching = useCallback(() => {
    setUpNext(null)
    setKeptWatching(true)
  }, [])

  const pauseAfterThis = useCallback(() => {
    setUpNext(null)
    setKeptWatching(true)
    setPauseAfter(true)
  }, [])

  useEffect(() => {
    if (!nextIsEpisode || duration <= 0) {
      return
    }

    // In the viewer's seconds, so the card comes up as long before the end at any speed.
    const left = (duration - position) / rate

    if (left > UP_NEXT_HIDE_ABOVE) {
      setUpNext(null)
      setKeptWatching(false)
      setPauseAfter(false)
    } else if (upNext === null && !keptWatching && !paused && left <= UP_NEXT_AT && left > 1) {
      setUpNext(UP_NEXT_COUNTDOWN)
    }
  }, [position, duration, rate, nextIsEpisode, upNext, keptWatching, paused])

  useEffect(() => {
    if (upNext === null || paused || problem) {
      return undefined
    }

    const tick = setTimeout(() => {
      if (upNext <= 1) {
        playNow()
      } else {
        setUpNext(upNext - 1)
      }
    }, 1000)

    return () => clearTimeout(tick)
  }, [upNext, paused, problem, playNow])

  /*
    When an episode ends, the driver moves to the next one. Pause after this holds it, paused at its
    start; Keep watching closes instead. Both are decided as the move happens, before it plays.
  */
  const endings = useRef({ pauseAfter, keptWatching, close, playerId })

  useEffect(() => {
    endings.current = { pauseAfter, keptWatching, close, playerId }
  })

  useEffect(() => {
    let seen = livePlayer(store.getState(), endings.current.playerId)
    let index = seen?.currentIndex ?? 0

    return store.subscribe(() => {
      const now = livePlayer(store.getState(), endings.current.playerId)

      if (!now || now.id !== seen?.id) {
        seen = now
        index = now?.currentIndex ?? 0

        return
      }

      if (now.currentIndex !== index) {
        const { pauseAfter: hold, keptWatching: leave } = endings.current
        // Next and Previous are the viewer's own move; only the end of an episode is held or left.
        const fromTheEnd = now.currentIndex > index && !!getEngine(now.id)?.element.ended

        index = now.currentIndex

        if (fromTheEnd && hold) {
          dispatch(videoActions.pause({ playerId: now.id }))
        } else if (fromTheEnd && leave) {
          dispatch(videoActions.pause({ playerId: now.id }))
          endings.current.close()
        }

        setUpNext(null)
        setPauseAfter(false)
        setKeptWatching(false)
      }

      index = now.currentIndex
    })
  }, [dispatch, store])

  // The end of the run closes the player, as the TV's does.
  useEffect(() => {
    if (status === VIDEO_STATUS.ENDED) {
      close()
    }
  }, [status, close])

  // --- Options ---

  const switchVersion = useCallback((versionIndex: number) => {
    const meta = playMeta(source?.videoId)
    const current = livePlayer(store.getState(), playerId)

    if (!meta?.movie || !current) {
      return
    }

    const single = current.sources.length === 1
    const at = getEngine(playerId)?.getPosition() ?? 0

    void play.movieById(meta.movie.movieId, { versionIndex, fromStart: true, resumeSeconds: single ? at : undefined })
  }, [play, playerId, source?.videoId, store])

  // --- Keys ---

  const keys = useRef<(event: KeyboardEvent) => void>(() => {})

  keys.current = (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || sheet) {
      return
    }

    const target = event.target as HTMLElement | null
    const typing = !!target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
    const onControl = !!target && ['BUTTON', 'A'].includes(target.tagName)

    if (event.key === 'Escape') {
      event.preventDefault()

      if (upNext !== null) {
        keepWatching()
      } else {
        close()
      }

      return
    }

    if (problem || !player || typing) {
      return
    }

    if (upNext !== null) {
      if (event.key === 'Enter' && !onControl) {
        event.preventDefault()
        playNow()

        return
      }

      if (event.key === 'ArrowUp') {
        event.preventDefault()
        pauseAfterThis()

        return
      }
    }

    const commands: Record<string, () => void> = {
      ' ': togglePlay,
      k: togglePlay,
      Enter: togglePlay,
      ArrowLeft: () => nudge(-(event.shiftKey ? SEEK_SHIFT_ARROW_SECONDS : SEEK_ARROW_SECONDS)),
      ArrowRight: () => nudge(event.shiftKey ? SEEK_SHIFT_ARROW_SECONDS : SEEK_ARROW_SECONDS),
      j: () => nudge(-SEEK_KEY_SECONDS),
      l: () => nudge(SEEK_KEY_SECONDS),
      ArrowUp: () => wake(),
      ArrowDown: () => setSheet('player'),
      o: () => setSheet('player'),
      f: toggleFullscreen,
      m: toggleMute,
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    const command = commands[key]

    if (!command || (onControl && (key === ' ' || key === 'Enter'))) {
      return
    }

    event.preventDefault()
    command()
    wake()
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => keys.current(event)

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // --- Pointer ---

  const onSurface = () => {
    if (pointer.current === 'mouse') {
      togglePlay()
    } else if (awake && !paused) {
      setAwake(false)
    } else {
      wake()
    }
  }

  if (!player || !source) {
    return null
  }

  const run = player.sources.length > 1
  const move = (to: 'next' | 'previous') => {
    setUpNext(null)
    dispatch(videoActions[to]({ playerId }))
    wake()
  }

  const shown = !problem && (paused || awake || scrubbing || nudged !== null || !!sheet)
  const spinning = diagnosing || (!problem && status === VIDEO_STATUS.PLAYING && (player.buffering || !ready))
  const meta = playMeta(source.videoId)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="player"
      data-status={player.status}
      data-video-id={source.videoId}
      data-start-seconds={source.resumeAtSeconds ?? 0}
      className={`absolute inset-0 ${shown || problem ? '' : 'cursor-none'}`}
      onPointerMove={(event: ReactPointerEvent) => {
        pointer.current = event.pointerType
        if (event.pointerType === 'mouse') wake()
      }}
      onPointerDown={(event: ReactPointerEvent) => {
        pointer.current = event.pointerType
      }}
    >
      <div
        ref={screen}
        aria-hidden="true"
        onClick={onSurface}
        onDoubleClick={toggleFullscreen}
        className="absolute inset-0 [&_video]:size-full [&_video]:object-contain [&_video::cue]:bg-transparent [&_video::cue]:text-transparent [&_video::cue]:[text-shadow:none]"
      />

      {spinning && <PlayerSpinner />}

      {!problem && (
        <PlayerChrome
          title={title}
          subtitle={source.subtitle}
          paused={paused}
          position={position}
          duration={duration}
          buffered={buffered}
          pending={nudged}
          shown={shown}
          onSeek={(seconds) => {
            seekTo(seconds)
            wake()
          }}
          onScrub={(seconds) => setScrubbing(seconds !== null)}
          onTogglePlay={togglePlay}
          onSkip={(seconds) => {
            dispatch(videoActions.seekBy({ playerId, seconds, from: from() }))
            wake()
          }}
          onPrevious={run ? () => move('previous') : undefined}
          onNext={run ? () => move('next') : undefined}
          nextDisabled={player.currentIndex >= player.sources.length - 1}
          rate={rate}
          onClose={close}
          onOptions={() => setSheet((was) => (was ? null : 'player'))}
          optionsRef={setOptionsButton}
          volume={player.volume}
          muted={player.muted}
          onVolume={(volume) => dispatch(videoActions.setVolume({ playerId, volume }))}
          onToggleMute={toggleMute}
          onFullscreen={document.fullscreenEnabled ? toggleFullscreen : undefined}
          fullscreen={fullscreen}
          aside={upNext !== null && next
            ? (
              <UpNext
                seconds={upNext}
                subtitle={next.subtitle || next.title}
                still={next.poster}
                onPlayNow={playNow}
                onPauseAfter={pauseAfterThis}
                onKeepWatching={keepWatching}
              />
            )
            : pauseAfter ? <PauseAfterChip /> : null}
          captions={<SubtitleView cues={cues} />}
        />
      )}

      {problem && (
        <PlayerError title={problem.title} body={problem.body} onRetry={problem.retry ? retry : undefined} onClose={close} />
      )}

      <PlayerOptions
        player={player}
        sheet={sheet}
        onSheet={setSheet}
        container={root}
        anchor={optionsButton}
        position={position}
        onVersion={meta?.movie ? switchVersion : () => {}}
      />
    </div>
  )
}

export default Player
