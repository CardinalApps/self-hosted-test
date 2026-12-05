import { useRef, useState, useSyncExternalStore } from 'react'
import { useSelector } from 'react-redux'
import { DotsThreeIcon } from '@cardinalapps/branding/icon'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { useStrings } from '../../../../hooks/useStrings'
import { audioSelectors } from '../../../../store/slices/music'
import { layoutActions, layoutSelectors } from '../../../../store/slices/layout'
import type { RepeatMode } from '../../../../store/slices/music/constants'
import { OptionsSheet } from '../../../forms/OptionsSheet'
import type { OptionsSpec } from '../../../forms/OptionsSheet'
import { QueueIcon } from '../../../shell/Glyphs'
import { gutter } from '../../../shell/Layout'
import { StopIcon } from '../glyphs'
import {
  formatRate, usePlaybackRate, usePlayerAudioParams, usePlayerStatus, usePlayerTransport, useRepeatOptions, useSharedVisiblePlayer,
} from '../hooks'
import { NowPlaying } from '../NowPlaying'
import { PlayerButton } from '../PlayerButton'
import { RepeatControl } from '../RepeatControl'
import { Scrubber } from '../Scrubber'
import { SpeedControl, rateChoices } from '../SpeedControl'
import { Transport } from '../Transport'
import { VolumeControl } from '../VolumeControl'
import strings from './i18n'

// The shell's own breakpoints: the sections become a side column from `wide`; a phone is under `narrow`.
const WIDE = '(width >= 64rem)'
const NARROW = '(width < 48rem)'

const useMedia = (query: string) => useSyncExternalStore(
  (change) => {
    const list = window.matchMedia(query)
    list.addEventListener('change', change)

    return () => list.removeEventListener('change', change)
  },
  () => window.matchMedia(query).matches,
  () => false,
)

// Each player's stored rate and volume on its Howl, whether or not it is the one shown.
const AudioParams = ({ playerId }: { playerId: string }) => {
  usePlayerAudioParams(playerId)

  return null
}

const QueueButton = () => {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const open = useSelector(layoutSelectors.playbackSidebarOpen)

  return (
    <PlayerButton
      icon={QueueIcon}
      label={open ? t('player-bar.queue.hide') : t('player-bar.queue.show')}
      on={open}
      aria-pressed={open}
      onClick={() => dispatch(layoutActions.togglePlaybackSidebar())}
      data-testid="player-queue"
    />
  )
}

type Step = 'main' | 'speed' | 'repeat'

/*
  A narrow bar's quieter controls, behind one button: speed and repeat open their choices in
  place, and stop. A phone's bar puts previous here too.
*/
const MoreControls = ({ playerId, previous }: { playerId: string, previous: boolean }) => {
  const t = useStrings(strings)
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('main')
  const transport = usePlayerTransport(playerId)
  const rate = usePlaybackRate(playerId)
  const repeat = useRepeatOptions(playerId)
  const repeatLabel = (mode: RepeatMode) => t.dynamic(`player-bar.repeat.${mode}`, mode)

  const specs: Record<Step, OptionsSpec> = {
    main: {
      id: 'player-more',
      title: t('player-bar.more-title'),
      options: [
        ...(previous ? [{ id: 'previous', label: t('player-bar.previous') }] : []),
        { id: 'speed', label: t('player-bar.speed'), aside: formatRate(rate.rate), chevron: true },
        { id: 'repeat', label: t('player-bar.repeat'), aside: repeatLabel(repeat.repeat), chevron: true },
        { id: 'stop', label: t('player-bar.stop') },
      ],
    },
    speed: {
      id: 'player-speed',
      title: t('player-bar.speed'),
      options: rateChoices(rate.steps),
      selectedId: String(rate.rate),
    },
    repeat: {
      id: 'player-repeat',
      title: t('player-bar.repeat'),
      options: repeat.options.map((mode) => ({ id: mode, label: repeatLabel(mode) })),
      selectedId: repeat.repeat,
    },
  }

  const pick = (id: string): boolean | void => {
    if (step === 'speed') {
      rate.set(Number(id))
    } else if (step === 'repeat') {
      repeat.set(id as RepeatMode)
    } else if (id === 'speed' || id === 'repeat') {
      setStep(id)
      return true
    } else if (id === 'previous') {
      void transport.previous()
    } else if (id === 'stop') {
      transport.stop()
    }
  }

  return (
    <>
      <PlayerButton
        ref={button}
        icon={DotsThreeIcon}
        label={t('player-bar.more')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setStep('main')
          setOpen((was) => !was)
        }}
        data-testid="player-more"
      />
      <OptionsSheet
        {...specs[step]}
        open={open}
        anchor={button.current}
        onPick={pick}
        onBack={step === 'main' ? undefined : () => setStep('main')}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

const Bar = ({ playerId, onSwitchPlayer }: { playerId: string, onSwitchPlayer: (playerId: string) => void }) => {
  const t = useStrings(strings)
  const wide = useMedia(WIDE)
  const narrow = useMedia(NARROW)
  const { status } = usePlayerStatus(playerId)
  const transport = usePlayerTransport(playerId)

  return (
    <section
      aria-label={t('player-bar.label')}
      data-testid="player-bar"
      data-state={status}
      data-player={playerId}
      className={`border-x-0 border-t-(length:--cb-rule-row) border-b-0 border-solid border-rule glass-ground ${gutter}`}
    >
      {wide
        ? (
          <div className="grid h-[5rem] grid-cols-[minmax(0,1fr)_minmax(0,34rem)_minmax(0,1fr)] items-center gap-m">
            <NowPlaying playerId={playerId} onSwitchPlayer={onSwitchPlayer} />
            <div className="flex min-w-0 flex-col items-center">
              <Transport playerId={playerId} start={<SpeedControl playerId={playerId} />} end={<RepeatControl playerId={playerId} />} />
              <Scrubber playerId={playerId} className="-mt-2xs" />
            </div>
            <div className="flex items-center justify-end gap-2xs">
              <PlayerButton icon={StopIcon} label={t('player-bar.stop')} onClick={transport.stop} data-testid="player-stop" />
              <VolumeControl playerId={playerId} />
              <QueueButton />
            </div>
          </div>
        )
        : (
          <div className="flex flex-col pt-2xs">
            <div className="flex items-center gap-2xs">
              <NowPlaying playerId={playerId} onSwitchPlayer={onSwitchPlayer} className="flex-1" />
              <Transport playerId={playerId} previous={!narrow} />
              <MoreControls playerId={playerId} previous={narrow} />
            </div>
            <Scrubber playerId={playerId} />
          </div>
        )}
    </section>
  )
}

/*
  The audio player along the bottom of the window, for the player the app is showing: what plays,
  the transport and the seek bar where the eye lands, the rest quiet at the sides (a phone's behind
  one button). Paper with a rule above; glass when the setting is on. With no player it draws
  nothing, as the legacy mini player did. It also keeps every player's stored rate and volume on
  its stream, which the legacy app only did while a player view was open.
*/
export const PlayerBar = () => {
  const [visible, setVisible] = useSharedVisiblePlayer()
  const playerIds = useAppSelector(audioSelectors.playerIds)

  return (
    <>
      {playerIds.split(',').filter(Boolean).map((id) => <AudioParams key={id} playerId={id} />)}
      {visible && <Bar playerId={visible} onSwitchPlayer={setVisible} />}
    </>
  )
}
