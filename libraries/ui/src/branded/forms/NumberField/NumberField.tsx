import { useEffect, useRef, useState } from 'react'
import type { FocusEvent } from 'react'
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
  // Called once a new number is settled on: on Enter, or when focus leaves the field.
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
 * A whole number between bounds, typed or stepped with − and +, the arrow keys, Home and End. Those
 * only change what the field shows: the value is handed on, clamped to the bounds, on Enter or when
 * focus leaves the field, and Esc puts back the saved value. A setting that reaches a server is
 * never changed by a stray key.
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
  const latest = useRef(draft)
  latest.current = draft
  // Esc starts the field afresh from the saved value, dropping whatever was typed into it.
  const [generation, setGeneration] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const refocus = useRef(false)

  useEffect(() => {
    if (refocus.current) {
      refocus.current = false
      input.current?.focus()
    }
  }, [generation])

  useEffect(() => setDraft(value), [value])

  const clamp = (next: number) => Math.min(Math.max(next, min ?? -Infinity), max ?? Infinity)

  const commit = () => {
    const next = latest.current
    if (next === null || Number.isNaN(next)) {
      setDraft(value)
      return
    }
    const settled = clamp(next)
    setDraft(settled)
    if (settled !== value) {
      onCommit(settled)
    }
  }

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      commit()
    }
  }

  return (
    <NumberFieldPrimitive.Root
      key={generation}
      value={draft}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onValueChange={(next) => {
        latest.current = next
        setDraft(next)
      }}
      format={{ useGrouping: false }}
      className="flex items-center gap-xs"
    >
      <NumberFieldPrimitive.Group
        data-slot="number-field"
        onBlur={onBlur}
        className="flex h-[2.75rem] items-stretch border-solid border-(length:--cb-rule-row) border-rule rounded-card bg-glass"
      >
        <NumberFieldPrimitive.Decrement className={stepper} aria-label={t('number-field.decrease')}>
          <Minus />
        </NumberFieldPrimitive.Decrement>
        <NumberFieldPrimitive.Input
          ref={input}
          data-testid={testId}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              commit()
            } else if (event.key === 'Escape' && (latest.current !== value || event.currentTarget.value !== String(value))) {
              event.stopPropagation()
              latest.current = value
              refocus.current = true
              setDraft(value)
              setGeneration((n) => n + 1)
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
      <span aria-hidden className="w-[3ch] type-body-s text-text-soft">{unit}</span>
    </NumberFieldPrimitive.Root>
  )
}
