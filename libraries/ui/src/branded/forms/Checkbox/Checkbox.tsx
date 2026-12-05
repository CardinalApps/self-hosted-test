import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox'
import { useId, type ReactNode } from 'react'

import { cn, ring } from '../recipes'

export type CheckboxProps = {
  /** What ticking it chooses, in sentence case: "Include specials". */
  label: ReactNode,
  /** What the choice means, in a sentence. */
  help?: ReactNode,
  checked?: boolean,
  defaultChecked?: boolean,
  /** Some but not all of what it stands for is chosen: a "Select all" over a partly ticked list. */
  indeterminate?: boolean,
  onCheckedChange?: (checked: boolean) => void,
  disabled?: boolean,
  name?: string,
  value?: string,
  className?: string,
  'data-testid'?: string,
}

/**
 * A choice in a form that takes effect when the form is saved, or one of several picked from a list:
 * a box before its label, ticked in ink in Haus and in the accent in Theater, with a dash when only part of what it stands for is
 * chosen. A setting that applies the moment it is flipped is a Switch instead.
 */
export const Checkbox = ({ label, help, onCheckedChange, className, 'data-testid': testId, ...props }: CheckboxProps) => {
  const labelId = useId()
  const helpId = useId()

  return (
    <label data-slot="checkbox-field" className={cn('group flex cursor-pointer items-start gap-xs has-data-disabled:cursor-not-allowed', className)}>
      <CheckboxPrimitive.Root
        data-slot="checkbox"
        data-testid={testId}
        aria-labelledby={labelId}
        aria-describedby={help ? helpId : undefined}
        onCheckedChange={onCheckedChange && ((checked) => onCheckedChange(checked))}
        className={cn(
          // One line of the label tall, so the box sits on the label's first line.
          'grid size-[1lh] shrink-0 place-items-center type-body',
          'border-solid border-(length:--cb-rule-row) border-rule bg-glass rounded-progress',
          // Theater's hairline is under 3:1 on its ground, too faint to be the only edge of an empty box.
          'theater:border-text-soft',
          'data-checked:border-primary data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary',
          'haus:data-checked:border-text haus:data-checked:bg-text haus:data-indeterminate:border-text haus:data-indeterminate:bg-text',
          '[transition-property:var(--cb-motion-properties)] duration-fast ease-standard',
          ring,
          'data-disabled:border-disabled data-disabled:bg-transparent data-disabled:data-checked:bg-disabled data-disabled:data-indeterminate:bg-disabled',
        )}
        {...props}
      >
        <CheckboxPrimitive.Indicator
          data-slot="checkbox-indicator"
          className="group/indicator flex size-full items-center justify-center text-on-accent haus:text-ground data-disabled:text-ground"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className="size-3/4" aria-hidden="true" focusable="false">
            <path className="group-data-indeterminate/indicator:hidden" d="M3.5 8.5l3 3 6-7" />
            <path className="hidden group-data-indeterminate/indicator:block" d="M4 8h8" />
          </svg>
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <span className="flex min-w-0 flex-col gap-2xs">
        <span id={labelId} className="type-body text-text group-has-data-disabled:text-disabled">{label}</span>
        {help && <span id={helpId} className="type-body-s text-text-soft">{help}</span>}
      </span>
    </label>
  )
}
