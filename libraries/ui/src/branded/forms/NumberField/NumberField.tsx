import { useEffect, useState } from 'react'
import { NumberField as NumberFieldPrimitive } from '@base-ui/react/number-field'
import { Icon, PlusIcon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'

import { cn, ring } from '../recipes'
import strings from './i18n'

export type NumberFieldProps = {
  value: number,
  min?: number,
  max?: number,
  step?: number,
  // Called once a new number is settled on: on a step, on Enter, or when the field loses focus.
  onCommit: (value: number) => void,
  // The unit after the number, for reading only ("ms").
  unit?: string,
  // The ids of the setting's name and help, from `SettingRow`.
  'aria-labelledby'?: string,
  'aria-describedby'?: string,
  disabled?: boolean,
  'data-testid'?: string,
}

const stepper = cn(
  'flex w-[2.75rem] cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-text',
  'hover:bg-surface-hover transition-colors duration-fast ease-standard motion-reduce:transition-none',
  'data-disabled:cursor-not-allowed data-disabled:text-disabled data-disabled:hover:bg-transparent',
  ring,
)

const Minus = () => <span aria-hidden className="block h-px w-[0.8em] bg-current" />

/**
 * A whole number between bounds, typed or stepped with − and +. The arrow keys step it too. The
 * value is handed on only once it settles, clamped to the bounds, so typing "8000" makes one
 * change, not four.
 */
export const NumberField = ({
  value,
  min,
  max,
  step = 1,
  onCommit,
  unit,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  disabled,
  'data-testid': testId,
}: NumberFieldProps) => {
  const t = useStrings(strings)
  const [draft, setDraft] = useState<number | null>(value)

  useEffect(() => setDraft(value), [value])

  const commit = (next: number | null) => {
    if (next === null || Number.isNaN(next)) {
      setDraft(value)
      return
    }
    if (next !== value) {
      onCommit(next)
    }
  }

  return (
    <NumberFieldPrimitive.Root
      value={draft}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onValueChange={(next) => setDraft(next)}
      onValueCommitted={commit}
      format={{ useGrouping: false }}
      className="flex items-center gap-xs"
    >
      <NumberFieldPrimitive.Group
        data-slot="number-field"
        className="flex h-[2.75rem] items-stretch border-solid border-(length:--cb-rule-row) border-rule rounded-card bg-glass"
      >
        <NumberFieldPrimitive.Decrement className={stepper} aria-label={t('number-field.decrease')}>
          <Minus />
        </NumberFieldPrimitive.Decrement>
        <NumberFieldPrimitive.Input
          data-testid={testId}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              commit(draft)
            }
          }}
          className={cn(
            'w-[7ch] min-w-0 border-0 bg-transparent px-2xs text-center type-body text-text [font-variant-numeric:tabular-nums]',
            'border-x-(length:--cb-rule-row) border-solid border-rule',
            ring,
            'focus-visible:-outline-offset-2 data-disabled:text-disabled',
          )}
        />
        <NumberFieldPrimitive.Increment className={stepper} aria-label={t('number-field.increase')}>
          <Icon icon={PlusIcon} />
        </NumberFieldPrimitive.Increment>
      </NumberFieldPrimitive.Group>
      {unit && <span aria-hidden className="type-body-s text-text-soft">{unit}</span>}
    </NumberFieldPrimitive.Root>
  )
}
