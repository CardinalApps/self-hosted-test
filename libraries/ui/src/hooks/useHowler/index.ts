import { useEffect, useMemo, useRef } from 'react'
import { Howl } from 'howler'
import { useAppDispatch } from '../useAppDispatch'
import { useAppSelector } from '../useAppSelector'

import { getSetting } from '@cardinalapps/app-settings/src'
import { SupportedLang } from '@cardinalapps/app-settings/src/types'
import { audioSelectors, audioActions, Player } from '../../store/slices/music'
import { PLAYBACK_STATE, REPEAT_MODE } from '../../store/slices/music/constants'
import { getJwt, JWT_TYPE, shouldRenewJwt } from '../../lib/auth/jwt'
import { cloudBearerTokenProvider } from '../../lib/auth/cloudBearerToken'
import { runTokenRefresh } from '../../lib/mediaServer/mediaServerAPI'
import { withRelayCredential } from '../../lib/mediaServer/resourceUrl'
import { settingsSelectors } from '../../store/slices/settings'
import { useUpsertHistoryEntryMutation } from '../../store/apis/musicHistory'
import next from '../../store/slices/music/thunks/next'

import { MEDIA_SERVER_HOST, isRelayedConnection, subscribeToMediaServerHost } from '../../../env'
import { toastActions } from '../../store/slices/toast'

import i18n from './i18n'

const howls = {}
const streamUrl = (id, token: string | null) => withRelayCredential(
  `${MEDIA_SERVER_HOST}/api/v1/music/stream/${id}?transcode&bitrate=320${token ? `&token=${token}` : ''}`,
)

// Howler resets a stream's position before it emits 'stop', so each stream reports its history ahead of an unload
const reportBeforeUnload = new WeakMap<Howl, () => void>()
const loadTimeouts = new WeakMap<Howl, ReturnType<typeof setTimeout>>()

const destroyHowl = (howl: Howl) => {
  clearTimeout(loadTimeouts.get(howl))
  howl.unload()
}

const unloadHowl = (howl: Howl) => {
  reportBeforeUnload.get(howl)?.()
  destroyHowl(howl)
}

const hasExpired = (token: string | null) => !!token && shouldRenewJwt(token, 0)

/*
  The tokens a stream URL was built with, which a media element cannot renew: the Media Server user's, and on the
  relay the cloud user's as well. A request made after either lapses is refused.
*/
const streamCredentials = () => ({
  media: getJwt(JWT_TYPE.MEDIA_SERVER_USER) as string | null,
  cloud: isRelayedConnection() ? getJwt(JWT_TYPE.CLOUD_USER) as string | null : null,
})

const credentialsExpired = ({ media, cloud }: ReturnType<typeof streamCredentials>) => (
  hasExpired(media) || hasExpired(cloud)
)

// Refreshes whichever of the stream's tokens has lapsed, through the same flows the API requests use
const renewCredentials = async ({ media, cloud }: ReturnType<typeof streamCredentials>) => {
  if (hasExpired(media)) {
    await runTokenRefresh()
  }

  if (hasExpired(cloud)) {
    await cloudBearerTokenProvider()
  }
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
   * `resume` rebuilds the same stream, from another origin or with fresh
   * tokens: it picks up at the given position in the state the player is
   * already in, and records no history, since nothing new started playing.
   */
  const createHowl = (player: Player, resume?: { seconds: number, playing: boolean }) => {
    const credentials = streamCredentials()
    const howl = new Howl({
      src: [streamUrl(player.trackId, credentials.media)],
      format: ['mp3'],
      html5: true,
      preload: true,
      autoplay: resume ? resume.playing : player.state === PLAYBACK_STATE.PLAYING,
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

    // Sends this stream's own track and position to the playback history
    const saveMusicHistory = (seconds: number) => {
      upsertHistory({
        trackId: player.trackId,
        queueItemId: player?.currentQueueItem?.queueItemId,
        seconds,
      })
    }

    reportBeforeUnload.set(howl, () => {
      if (howl.playing()) {
        const position = howl.seek()
        saveMusicHistory(typeof position === 'number' ? position : 0)
      }
    })

    loadTimeouts.set(howl, setTimeout(() => {
      if (howls[player.id] !== howl) {
        return
      }

      howl.unload()
      // Provide fromTrackId in case the user has manually clicked "next" while this is loading
      dispatch(next({ playerId: player.id, fromTrackId: player.trackId }))
      dispatch(toastActions.addToQueue({
        title: i18n['howler.playback-timeout'][lang],
        ttl: 5000,
        type: 'danger',
      }))
    }, audio_playback_timeout as number))

    howl.on('load', () => {
      clearTimeout(loadTimeouts.get(howl))
      // Howl may be destroyed before load is complete
      if (howl) {
        if (!resume) {
          saveMusicHistory(player.currentSeconds ?? 0)
        }
        howl.seek(resume ? resume.seconds : player.currentSeconds)
        dispatch(audioActions.loaded({ playerId: player.id, maxConcurrentPlayingPlayers: maxConcurrentAudioStreams }))
      }
    })

    howl.on('end', () => {
      saveMusicHistory(howl.duration())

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

    /*
      A media element cannot say why a request failed, but one made with a lapsed token was refused, and every seek
      past the buffer is a new request. Refresh the session and rebuild the stream where it was; a stream that never
      loaded starts over as it would have. One try per stream, so a session that cannot be refreshed stays stopped.
    */
    let recovering = false
    howl.on('loaderror', async () => {
      if (recovering || howls[player.id] !== howl || !credentialsExpired(credentials)) {
        return
      }
      recovering = true

      const wasLoaded = howl.state() === 'loaded'
      const position = howl.seek()

      try {
        await renewCredentials(credentials)
      } catch {
        return
      }

      if (howls[player.id] !== howl || credentialsExpired(streamCredentials())) {
        return
      }

      destroyHowl(howl)

      const current = playersRef.current?.[player.id] ?? player
      howls[player.id] = createHowlRef.current(current, wasLoaded
        ? {
          seconds: typeof position === 'number' ? position : current.currentSeconds ?? 0,
          playing: current.state === PLAYBACK_STATE.PLAYING,
        }
        : undefined)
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
      destroyHowl(howl)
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
        unloadHowl(howls[howlPlayerId])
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
        unloadHowl(howl)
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
