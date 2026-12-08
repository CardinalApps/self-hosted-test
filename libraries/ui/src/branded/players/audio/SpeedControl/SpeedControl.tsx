import { useRef, useState } from 'react'

import { useStrings } from '../../../../hooks/useStrings'
import { cn } from '../../../forms/recipes'
import { OptionsSheet } from '../../../forms/OptionsSheet'
import { focusRing } from '../../../shell/Layout'
import { formatRate, usePlaybackRate } from '../hooks'
import strings from '../PlayerBar/i18n'

export const rateChoices = (steps: readonly number[]) => steps.map((step) => ({ id: String(step), label: formatRate(step) }))

/*
  The speed, written as it is (`1×`), soft at normal speed and in ink at any other. It opens the
  speeds on offer.
*/
export const SpeedControl = ({ playerId }: { playerId: string }) => {
  const t = useStrings(strings)
  const { rate, steps, set } = usePlaybackRate(playerId)
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const changed = rate !== 1

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`${t('player-bar.speed')}: ${formatRate(rate)}`}
        title={t('player-bar.speed')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        data-testid="player-speed"
        data-rate={rate}
        className={cn(
          'relative flex h-[2.5rem] min-w-[2.5rem] shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent px-2xs',
          'font-text text-(length:--cb-type-body-s-font-size) tabular-nums transition-colors duration-fast ease-standard motion-reduce:transition-none hover:bg-surface-hover',
          changed
            ? 'text-text after:absolute after:inset-x-[0.75rem] after:bottom-[0.375rem] after:h-(--cb-rule-row) after:bg-text'
            : 'text-text-soft hover:text-text',
          focusRing,
        )}
      >
        {formatRate(rate)}
      </button>
      <OptionsSheet
        id="player-speed"
        open={open}
        title={t('player-bar.speed')}
        options={rateChoices(steps)}
        selectedId={String(rate)}
        anchor={button.current}
        onPick={(id) => set(Number(id))}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
