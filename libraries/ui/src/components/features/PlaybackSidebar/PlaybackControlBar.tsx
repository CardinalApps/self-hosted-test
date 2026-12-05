import { useState } from 'react'
import clsx from 'clsx'

import Toolbar from '../../interaction/Toolbar'
import Cycle from '../../interaction/Toolbar/items/Cycle'
import { ToolbarItem } from '../../interaction/Toolbar/types'
import type { ToolbarItems, CycleOption } from '../../interaction/Toolbar/types'
import Popout from '../../layout/Popout'
import Scrubber from '../../interaction/Scrubber'

import { useAppSelector } from '../../../hooks/useAppSelector'

import { audioSelectors } from '../../../store/slices/music'
import { REPEAT_MODE, RepeatMode } from '../../../store/slices/music/constants'
import { settingsSelectors } from '../../../store/slices/settings'
import { RATE_STEPS, formatRate, usePlaybackRate } from '../AudioPlayer/hooks/usePlaybackRate'
import { usePlayerPaging } from '../AudioPlayer/hooks/usePlayerPaging'
import { usePlayerTransport } from '../AudioPlayer/hooks/usePlayerTransport'
import { useRepeatOptions } from '../AudioPlayer/hooks/useRepeatOptions'
import { useVolumeControl } from '../AudioPlayer/hooks/useVolumeControl'

import audioPlayerI18n from '../AudioPlayer/i18n'

import './PlaybackControlBar.css'

const volumeIcon = (volume: number) => {
  if (volume <= 0) {
    return 'fa-volume-off'
  }
  if (volume < 0.5) {
    return 'fa-volume-down'
  }
  return 'fa-volume-up'
}

type PlaybackControlBarProps = {
  playerId: string,
  onSwitchPlayer?: (playerId: string) => void,
}

/**
 * Stop, repeat, speed, and volume for the wide player: secondary controls that sit in
 * their own toolbar under the seek bar.
 */
const PlaybackControlBar = ({ playerId, onSwitchPlayer }: PlaybackControlBarProps) => {
  const { enable_glass, lang } = useAppSelector(settingsSelectors.current)
  const players = useAppSelector(audioSelectors.players)
  const player = players?.[playerId]

  const { repeat, options: repeatModes, set: setRepeat } = useRepeatOptions(playerId)
  const { rate, set: setRate } = usePlaybackRate(playerId)
  const { volume: displayVolume, change: changeVolume, commit: commitVolume } = useVolumeControl(playerId)
  const volume = player?.volume ?? 1
  const transport = usePlayerTransport(playerId)
  const paging = usePlayerPaging(playerId, onSwitchPlayer)

  const [ratePopoutIsOpen, setRatePopoutIsOpen] = useState(false)
  const [volumePopoutIsOpen, setVolumePopoutIsOpen] = useState(false)

  if (!player) {
    return null
  }

  const title = (key: string) => audioPlayerI18n[key]?.[lang as string]

  // More than one audio stream can run at once; the arrows page the sidebar through them
  const showPlayerArrows = paging.canPage
  const changePlayer = (change: 'prev' | 'next') => (change === 'next' ? paging.next() : paging.previous())

  // Off -> queue -> track, skipping "queue" when there is nothing to loop
  const repeatIcons = {
    [REPEAT_MODE.OFF]: 'fa-ban',
    [REPEAT_MODE.QUEUE]: 'fa-retweet',
    [REPEAT_MODE.TRACK]: 'fa-redo-alt',
  }
  const repeatOptions: CycleOption[] = repeatModes.map((mode) => ({
    value: mode,
    icon: repeatIcons[mode],
    title: title(`audio-player.playback.repeat.${mode}`),
  }))

  // One group per control, so each gets a border of its own
  const items: ToolbarItems = [
    ...(showPlayerArrows ? [[{
      slug: 'prev-player',
      title: title('audio-player.pagination.prev'),
      render: ToolbarItem.ICON,
      extra: {
        icon: 'far fa-arrow-alt-circle-left',
        onClick: () => changePlayer('prev'),
      },
    }]] : []),
    [{
      slug: 'repeat',
      /*
        The player's repeat mode lives in the music slice, not in the toolbar's own values, so
        the built-in Cycle is rendered directly: the live mode rides in as `initialValue` (the
        toolbar store never holds a value to shadow it) and changes dispatch to the player.
      */
      render: () => (
        <Cycle
          item={{ slug: 'repeat', options: repeatOptions, initialValue: repeat }}
          onChange={(_slug, newVal) => setRepeat(newVal as RepeatMode)}
        />
      ),
    }],
    [{
      slug: 'rate',
      render: () => (
        <Popout
          open={ratePopoutIsOpen}
          onClose={() => setRatePopoutIsOpen(false)}
          position="tc"
          origin="bm"
          offset={10}
          width={128}
          className="playback-rate-popout"
          trigger={
            <button
              className={clsx('toolbar-button', 'rate', rate !== 1 && 'is-active')}
              title={title('audio-player.playback.rate')}
              onClick={() => setRatePopoutIsOpen((open) => !open)}
            >
              <span className="playback-rate-value toolbar-button-hover-highlight">{formatRate(rate)}</span>
            </button>
          }
        >
          {RATE_STEPS.map((step) => (
            <button
              key={step}
              type="button"
              className={clsx('playback-rate-option', step === rate && 'is-selected')}
              onClick={() => {
                setRate(step)
                setRatePopoutIsOpen(false)
              }}
            >
              {formatRate(step)}
            </button>
          ))}
        </Popout>
      ),
    }],
    [{
      slug: 'volume',
      render: () => (
        <Popout
          open={volumePopoutIsOpen}
          onClose={() => setVolumePopoutIsOpen(false)}
          position="bm"
          origin="tc"
          offset={10}
          className="playback-volume-popout"
          trigger={
            <button
              className="toolbar-button"
              title={title('audio-player.playback.volume')}
              onClick={() => setVolumePopoutIsOpen((open) => !open)}
            >
              <i className={clsx('toolbar-icon', 'fas', volumeIcon(displayVolume))} />
            </button>
          }
        >
          <div className="playback-volume-slider">
            {/* Drag applies straight to the Howl for instant feedback and tracks a local
                value so the readout follows; the store is written on release so a drag
                does not thrash the persisted state. */}
            <Scrubber
              vertical
              value={volume}
              min={0}
              max={1}
              onChange={({ value }) => changeVolume(value)}
              onChangeEnd={({ value }) => commitVolume(value)}
            />
            <span className="playback-volume-value">{Math.round(displayVolume * 100)}%</span>
          </div>
        </Popout>
      ),
    }],
    [{
      slug: 'stop',
      title: title('audio-player.playback.stop'),
      render: ToolbarItem.ICON,
      extra: {
        icon: 'fa-stop',
        onClick: () => transport.stop(),
      },
    }],
    ...(showPlayerArrows ? [[{
      slug: 'next-player',
      title: title('audio-player.pagination.next'),
      render: ToolbarItem.ICON,
      extra: {
        icon: 'far fa-arrow-alt-circle-right',
        onClick: () => changePlayer('next'),
      },
    }]] : []),
  ]

  return (
    <div className="playback-control-bar">
      <Toolbar
        name="playback-controls"
        slim
        className={clsx(enable_glass && 'glass')}
        collider=""
        items={items}
      />
    </div>
  )
}

export default PlaybackControlBar
