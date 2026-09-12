import { useEffect, useMemo, useRef } from 'react'
import { Howl } from 'howler'
import { useAppDispatch } from '../useAppDispatch'
import { useAppSelector } from '../useAppSelector'

import { getSetting } from '@cardinalapps/app-settings/src'
import { SupportedLang } from '@cardinalapps/app-settings/src/types'
import { audioSelectors, audioActions, Player } from '../../store/slices/music'
import { CACHED_SEEK_SESSION_STORAGE_KEY, PLAYBACK_STATE, REPEAT_MODE } from '../../store/slices/music/constants'
import { authorizedFetchHeaders, getJwt, JWT_TYPE } from '../../lib/auth/jwt'
import { withRelayCredential } from '../../lib/mediaServer/resourceUrl'
import { settingsSelectors } from '../../store/slices/settings'
import { useUpsertHistoryEntryMutation } from '../../store/apis/musicHistory'
import next from '../../store/slices/music/thunks/next'

import { MEDIA_SERVER_HOST, subscribeToMediaServerHost } from '../../../env'
import { toastActions } from '../../store/slices/toast'

import i18n from './i18n'

const howls = {}
const streamUrl = (id) => {
  const token = getJwt(JWT_TYPE.MEDIA_SERVER_USER)
  return withRelayCredential(
    `${MEDIA_SERVER_HOST}/api/v1/music/stream/${id}?transcode&bitrate=320${token ? `&token=${token}` : ''}`,
  )
}

export const getHowl = (playerId) => howls?.[playerId]
export const hasHowl = (playerId) => !!howls?.[playerId]

/**
 * This custom hook is a connector between Redux, where the current playback
 * state is stored, and Howler, which drives audio playback in the browser.
 * 
 * This hook supports playback of simultaneous audio streams. Each audio stream
 * gets one AudioPlayer in the UI. In this code, "player" refers to these
 * AudioPlayers in the UI.
 * 
 * A single instance of this hook should be placed anywhere in the component
 * tree, and should not be unmounted.
 */
export default function useHowler() {
  const dispatch = useAppDispatch()
  const players = useAppSelector(audioSelectors.players)
  const playerIds = useAppSelector(audioSelectors.playerIds)
  const loading = useAppSelector(audioSelectors.loading)
  const loadingIds = useAppSelector(audioSelectors.loadingIds)
  const playing = useAppSelector(audioSelectors.playing)
  const playingIds = useAppSelector(audioSelectors.playingIds)
  const paused = useAppSelector(audioSelectors.paused)
  const pausedIds = useAppSelector(audioSelectors.pausedIds)
  const {
    lang,
    max_concurrent_audio_streams,
    audio_playback_timeout,
  } = useAppSelector(settingsSelectors.current)

  const {
    defaultValue: defaultMaxConcurrentAudioStreams,
  } = useMemo(() => getSetting('max_concurrent_audio_streams')('music', lang as SupportedLang), [])
  const maxConcurrentAudioStreams = Number(max_concurrent_audio_streams || defaultMaxConcurrentAudioStreams)

  const [upsertHistory] = useUpsertHistoryEntryMutation()

  // A Howl's callbacks are created once and capture the player as it was then, but a
  // player's `repeat` can change mid-track. This ref hands those callbacks the live value.
  const playersRef = useRef(players)
  useEffect(() => {
    playersRef.current = players
  }, [players])

  /**
   * Creates a new Howl instance for a player. Includes callbacks for
   * synchronizing the playback with Redux.
   *
   * `resume` rebuilds the same stream from another origin: it picks up at the
   * given position in the state the player is already in, and records no
   * history, since nothing new started playing.
   */
  const createHowl = (player: Player, resume?: { seconds: number, playing: boolean }) => {
    // FIXME the onerror cb fires every time, I think because there is no public
    // URL for the audio file?
    const howl = new Howl({
      src: [streamUrl(player.trackId)],
      format: ['mp3'],
      html5: true,
      preload: true,
      autoplay: resume ? resume.playing : player.state === PLAYBACK_STATE.PLAYING,
      xhr: {
        method: 'GET',
        headers: authorizedFetchHeaders(JWT_TYPE.MEDIA_SERVER_USER),
      },
    })

    /*
      Web Audio hands back silence for a media element that was fetched without CORS, which is
      what the visualizers would be left analysing, and Howler never sets the attribute itself.
      It is only read when a load begins, hence the reload — nothing has buffered yet here.
    */
    const node = howl._sounds?.[0]?._node
    if (node instanceof HTMLMediaElement) {
      node.crossOrigin = 'anonymous'
      node.load()
    }

    /**
     * Send playback history to the media server.
     */
    const saveMusicHistory = (playerId, trackId, queueItemId) => {
      let seconds = 0
      try {
        const cachedSeek = JSON.parse(sessionStorage.getItem(CACHED_SEEK_SESSION_STORAGE_KEY))
        if (cachedSeek[playerId]) {
          seconds = cachedSeek[playerId]
          delete cachedSeek[playerId]
        }
        sessionStorage.setItem(CACHED_SEEK_SESSION_STORAGE_KEY, JSON.stringify(cachedSeek))
      } catch (error) {
        console.error(error)
      }
      upsertHistory({
        trackId,
        queueItemId,
        seconds,
      })
    }

    const timeout: ReturnType<typeof setTimeout> = setTimeout(() => {
      howl.unload()
      // Provide fromTrackId in case the user has manually clicked "next" while this is loading
      dispatch(next({ playerId: player.id, fromTrackId: player.trackId }))
      dispatch(toastActions.addToQueue({
        title: i18n['howler.playback-timeout'][lang],
        ttl: 5000,
        type: 'danger',
      }))
    }, audio_playback_timeout as number)

    howl.on('load', () => {
      clearTimeout(timeout)
      // Howl may be destroyed before load is complete
      if (howl) {
        if (!resume) {
          saveMusicHistory(player.id, player.trackId, player?.currentQueueItem?.queueItemId)
        }
        howl.seek(resume ? resume.seconds : player.currentSeconds)
        dispatch(audioActions.loaded({ playerId: player.id, maxConcurrentPlayingPlayers: maxConcurrentAudioStreams }))
      }
    })

    howl.on('end', () => {
      saveMusicHistory(player.id, player.trackId, player?.currentQueueItem?.queueItemId)

      // Loop the current track: restart it here rather than advancing. This lives in the
      // driver, like seeking, because it is a replay of the same stream. Loop-queue, by
      // contrast, is a real advance and is handled by the next() thunk.
      if (playersRef.current?.[player.id]?.repeat === REPEAT_MODE.TRACK) {
        howl.seek(0)
        howl.play()
        return
      }

      dispatch(next({ playerId: player.id }))
    })

    howl.on('stop', () => {
      saveMusicHistory(player.id, player.trackId, player?.currentQueueItem?.queueItemId)
    })

    return howl
  }

  // The connection listener below outlives every render, so it reaches createHowl through this
  const createHowlRef = useRef(createHowl)
  useEffect(() => {
    createHowlRef.current = createHowl
  })

  /**
   * Reinitialize all howls on app init.
   */
  useEffect(() => {
    // Look for new players and create Howls we don't have
    Object.values(players).forEach((player) => {
      if (!hasHowl(player.id)) {
        howls[player.id] = createHowl(player)
      }
    })
  }, [])

  /*
   * A Cardinal-hosted app can move to another path to the same server mid-session — the
   * remembered LAN origin turns out to be dead and the walk lands on the relay — and a Howl keeps
   * the URL it was created with. Rebuild every stream on the new origin where it left off, so a
   * track that was about to fail carries on instead. Redux, not the Howl, says whether it should
   * be playing: a stream that never got going still has to start. A self-hosted build never
   * changes origin, so this never fires there.
   */
  useEffect(() => subscribeToMediaServerHost((origin) => {
    if (!origin) {
      return
    }

    Object.values(playersRef.current).forEach((player) => {
      const howl = getHowl(player.id)
      if (!howl) {
        return
      }

      const position = howl.seek()
      howl.unload()
      howls[player.id] = createHowlRef.current(player, {
        seconds: typeof position === 'number' ? position : player.currentSeconds ?? 0,
        playing: player.state === PLAYBACK_STATE.PLAYING,
      })
    })
  }), [])

  /**
   * When there is a change in Player IDs.
   */
  useEffect(() => {
    // Look for stale Howl instances and destroy them
    Object.keys(howls).forEach((howlPlayerId) => {
      if (!Object.values(players).find((player) => player.id === howlPlayerId)) {
        howls[howlPlayerId].unload()
        delete howls[howlPlayerId]
      }
    })
  }, [playerIds])

  /**
   * When there is a change in the currently loading tracks.
   * 
   * Create howls for the tracks, and overwrite the current howl if necessary.
   */
  useEffect(() => {
    loading.forEach((player: Player) => {
      const howl = getHowl(player.id)
      if (howl) {
        howl.unload()
        delete howls[player.id]
      }
      howls[player.id] = createHowl(player)
    })
  }, [loadingIds])

  /**
   * When there is a change in the currently playing tracks.
   * 
   * Propagate the playing state to the howls.
   */
  useEffect(() => {
    playing.forEach((player: Player) => {
      const howl = getHowl(player.id)
      if (!howl.playing()) {
        howl.play()
      }
    })
  }, [playingIds])

  /**
   * When there is a change in the currently paused tracks.
   * 
   * Propagate the paused state to the howls.
   */
  useEffect(() => {
    paused.forEach((player: Player) => {
      const howl = getHowl(player.id)
      if (howl?.playing()) {
        howl.pause()
      }
    })
  }, [pausedIds])
}
