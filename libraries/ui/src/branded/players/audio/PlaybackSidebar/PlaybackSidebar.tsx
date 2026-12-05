import { useLayoutEffect, useRef } from 'react'
import { Icon, XIcon } from '@cardinalapps/branding/icon'

import { useRecentlyPlayedTracks } from '../../../../components/features/PlaybackSidebar/hooks/useRecentlyPlayedTracks'
import { usePlaybackSidebarEscape, usePlaybackSidebarState } from '../../../../components/features/PlaybackSidebar/hooks/usePlaybackSidebarState'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { getHowl } from '../../../../hooks/useHowler'
import { useReleaseCover } from '../../../../hooks/useReleaseCover'
import { useStrings } from '../../../../hooks/useStrings'
import { useGetMusicTrackQuery, useGetMusicTracksQuery } from '../../../../store/apis/musicTracks'
import { audioSelectors } from '../../../../store/slices/music'
import type { Player } from '../../../../store/slices/music'
import { PLAYBACK_STATE } from '../../../../store/slices/music/constants'
import { Queue } from '../Queue/Queue'
import { LevelBars } from '../../../media/music/playback'
import { focusRing } from '../../../shell/Layout'
import { queueToggles, useFocusRescue } from '../focusRescue'
import { useSharedVisiblePlayer } from '../hooks'
import { VolumeControl } from '../VolumeControl'
import { RecentlyPlayed } from '../RecentlyPlayed/RecentlyPlayed'
import { Visualizer } from '../Visualizer/Visualizer'
import strings from './i18n'

type Howl = { _sounds?: Array<{ _node?: HTMLMediaElement }> }

// The audio element behind a player's stream, which the visualizers listen to.
const mediaElementOf = (playerId: string) => (getHowl(playerId) as Howl | undefined)?._sounds?.[0]?._node ?? null

const PlayerDots = ({ players, visible }: { players: Record<string, Player>, visible: string }) => {
  const t = useStrings(strings)
  const ids = Object.keys(players)

  if (ids.length < 2) {
    return null
  }

  return (
    <ol aria-label={t('playback-sidebar.players')} data-testid="player-dots" className="m-0 flex list-none items-center gap-2xs p-0">
      {ids.map((id, index) => {
        const playing = players[id].state === PLAYBACK_STATE.PLAYING
        return (
          <li
            key={id}
            aria-current={id === visible || undefined}
            aria-label={t(playing ? 'playback-sidebar.player-playing' : 'playback-sidebar.player', { n: index + 1 })}
            className={`size-[0.5rem] rounded-circle ${playing ? 'bg-primary' : id === visible ? 'bg-text' : 'bg-rule'}`}
          />
        )
      })}
    </ol>
  )
}

/*
  The track on screen: its cover (the visualizer) given the column's width, its title and artists,
  and the accent's bars. Narrower than the player bar's volume, the volume is here. No artwork
  colour reaches the column: over a wall of covers, glass and a wash together turned it muddy.
*/
const NowPlaying = ({ player, players }: { player: Player, players: Record<string, Player> }) => {
  const t = useStrings(strings)
  const { data: track } = useGetMusicTrackQuery({ id: player.trackId })
  const [coverSrc] = useReleaseCover(track?.release?.id ?? (null as unknown as string), 'medium_nocrop')
  const playing = player.state === PLAYBACK_STATE.PLAYING

  return (
    <section aria-label={t('playback-sidebar.now-playing')} data-testid="now-playing" className="flex flex-col gap-s px-s pt-s">
      <Visualizer key={player.id} coverSrc={coverSrc} mediaElement={mediaElementOf(player.id)} data-testid="now-playing-artwork" />
      <div className="flex items-start gap-xs">
        <div className="flex min-w-0 flex-1 flex-col">
          <p data-testid="now-playing-title" className="m-0 type-body font-semibold text-text [overflow-wrap:anywhere]">{track?.title ?? ' '}</p>
          <p data-testid="now-playing-artists" className="m-0 truncate type-body-s text-text-soft">
            {track?.artists?.map((artist) => artist.name).join(', ') ?? ' '}
          </p>
        </div>
        <LevelBars moving={playing} className={`mt-[0.25rem] shrink-0 ${playing ? 'text-primary' : 'text-text-soft'}`} />
      </div>
      <VolumeControl playerId={player.id} stretch className="lg:hidden" />
      <PlayerDots players={players} visible={player.id} />
    </section>
  )
}

// Whatever the sidebar was opened from, while it still shows; else a queue toggle.
const openedFrom = (opener: Element | null) => [opener !== document.body ? opener : null, ...queueToggles()]

/**
 * What goes in the playback sidebar's column. While a track is on screen: the track, then what
 * plays after it. While nothing plays: the latest listens, or a line saying there's nothing yet,
 * or that there's no music indexed at all. The column scrolls as one and opens at its top. Esc
 * closes it, and so does a close button where it covers the page; focus inside goes back to what
 * opened it.
 */
export const PlaybackSidebar = () => {
  const t = useStrings(strings)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const opener = useRef<Element | null>(null)
  const { open, mode, close } = usePlaybackSidebarState()
  const players = useAppSelector(audioSelectors.players)
  const [visiblePlayer] = useSharedVisiblePlayer()
  const player = visiblePlayer ? players?.[visiblePlayer] : undefined
  const { data: probe, isSuccess } = useGetMusicTracksQuery({ take: 1 })
  // Held until the probe answers, so a slow reply doesn't flash the message at someone who has music
  const noMusic = isSuccess && !(Array.isArray(probe) ? probe[0] : []).length

  usePlaybackSidebarEscape(open, (event) => event.defaultPrevented)
  useFocusRescue(rootRef, () => openedFrom(opener.current))

  useLayoutEffect(() => {
    opener.current = document.activeElement
    scrollRef.current?.scrollTo({ top: 0 })
  }, [])

  return (
    <div ref={rootRef} data-testid="playback-sidebar" data-mode={mode} className="flex min-h-0 flex-1 flex-col">
      <div className="flex justify-end px-2xs pt-2xs lg:hidden">
        <button
          type="button"
          aria-label={t('playback-sidebar.close')}
          title={t('playback-sidebar.close')}
          onClick={close}
          data-testid="playback-sidebar-close"
          className={`flex size-[2.75rem] cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[1.25rem] text-text-soft transition-colors duration-fast ease-standard hover:bg-surface-hover hover:text-text motion-reduce:transition-none ${focusRing}`}
        >
          <Icon icon={XIcon} />
        </button>
      </div>
      <div ref={scrollRef} data-testid="playback-sidebar-scroll" className="relative flex flex-1 flex-col overflow-y-auto overscroll-contain">
        {/* Across a tablet the column keeps a phone's measure, so the cover doesn't push the rest out of view. */}
        <div className="mx-auto flex w-full max-w-[30rem] flex-col gap-l pb-l">
          {player
            ? (
              <>
                <NowPlaying player={player} players={players} />
                <Queue
                  playerId={player.id}
                  queueId={player.queue?.queueId}
                  currentQueueItemId={player.currentQueueItem?.queueItemId}
                  scrollRef={scrollRef}
                />
              </>
            )
            : noMusic
              ? <p className="m-0 p-s type-body-s text-text-soft">{t('playback-sidebar.no-media')}</p>
              : <Idle />}
        </div>
      </div>
    </div>
  )
}

const Idle = () => {
  const t = useStrings(strings)
  const recent = useRecentlyPlayedTracks()

  return (
    <div className="flex flex-col pt-s">
      {recent.length
        ? <RecentlyPlayed />
        : <p data-testid="playback-sidebar-idle" className="m-0 px-s type-body-s text-text-soft">{t('playback-sidebar.idle')}</p>}
    </div>
  )
}
