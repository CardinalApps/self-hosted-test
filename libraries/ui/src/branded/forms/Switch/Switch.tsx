import { Switch as SwitchPrimitive } from '@base-ui/react/switch'
import { useId, type ReactNode } from 'react'

import { cn, ring, squareOrRound } from '../recipes'

export type SwitchProps = {
  /** What it turns on, in sentence case: "Autoplay the next episode". */
  label: ReactNode,
  /** What turning it on does, in a sentence. */
  help?: ReactNode,
  checked?: boolean,
  defaultChecked?: boolean,
  onCheckedChange?: (checked: boolean) => void,
  disabled?: boolean,
  name?: string,
  className?: string,
  'data-testid'?: string,
}

/**
 * A setting that takes effect the moment it is flipped, with its label before it and its help under
 * the label: a row in a settings list. On is ink in Haus, where red is kept for what plays and the
 * one primary action, and the accent in Theater. The track and its thumb are square in Haus and
 * round in Theater. A choice that waits for a Save is a Checkbox instead.
 */
export const Switch = ({ label, help, onCheckedChange, className, 'data-testid': testId, ...props }: SwitchProps) => {
  const labelId = useId()
  const helpId = useId()

  return (
    <label
      data-slot="switch-field"
      className={cn('group flex cursor-pointer items-center justify-between gap-s has-data-disabled:cursor-not-allowed', className)}
    >
      <span className="flex min-w-0 flex-col gap-2xs">
        <span id={labelId} className="type-body text-text group-has-data-disabled:text-disabled">{label}</span>
        {help && <span id={helpId} className="type-body-s text-text-soft">{help}</span>}
      </span>
      <SwitchPrimitive.Root
        data-slot="switch"
        data-testid={testId}
        // Named by the label alone: the help is a description, not part of the name.
        aria-labelledby={labelId}
        aria-describedby={help ? helpId : undefined}
        onCheckedChange={onCheckedChange && ((checked) => onCheckedChange(checked))}
        className={cn(
          'inline-flex h-s w-m shrink-0 items-center',
          'border-solid border-(length:--cb-rule-row) border-rule bg-glass-strong',
          'data-checked:border-primary data-checked:bg-primary',
          'haus:data-checked:border-text haus:data-checked:bg-text',
          squareOrRound,
          '[transition-property:var(--cb-motion-properties)] duration-fast ease-standard',
          ring,
          'data-disabled:border-disabled data-disabled:bg-transparent',
        )}
        {...props}
      >
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className={cn(
            'aspect-square h-full bg-text',
            // Haus: a smaller, quieter thumb while off, so off and on (ink with a paper thumb) never read alike.
            'haus:border-(length:--cb-rule-row) haus:border-solid haus:border-transparent haus:bg-text-soft haus:bg-clip-padding',
            squareOrRound,
            '[transition-property:translate,background-color] duration-fast ease-standard',
            'data-checked:translate-x-[calc(var(--spacing-m)-var(--spacing-s))] data-checked:bg-on-accent haus:data-checked:bg-ground',
            'data-disabled:bg-disabled',
          )}
        />
      </SwitchPrimitive.Root>
    </label>
  )
}
