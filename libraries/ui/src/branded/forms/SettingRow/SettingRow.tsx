import { useId } from 'react'
import type { ReactNode } from 'react'

import { cn } from '../recipes'

export type SettingsSectionProps = {
  // The section's name, drawn as a label. Without one the rows simply follow what came before.
  label?: string,
  children: ReactNode,
  className?: string,
  'data-testid'?: string,
}

/**
 * A few settings under one label heading. Sections are set apart by space, never boxed; a list of
 * them is one column. Put `Switch`es and `SettingRow`s in it.
 */
export const SettingsSection = ({ label, children, className, 'data-testid': testId }: SettingsSectionProps) => {
  const id = useId()

  return (
    <section data-slot="settings-section" data-testid={testId} aria-labelledby={label ? id : undefined} className={cn('flex flex-col gap-s [&+&]:mt-l', className)}>
      {label && <h3 id={id} className="m-0 type-label text-label">{label}</h3>}
      {children}
    </section>
  )
}

export type SettingRowProps = {
  // The setting's plain name.
  label: ReactNode,
  // One line, only where the name is not enough.
  help?: ReactNode,
  /*
    The one control, given the ids of the name and the help so it can be named and described by
    them: `aria-labelledby={labelId}`. A control below the name (a list of swatches, a wide field)
    sets `stacked`.
  */
  children: (ids: { labelId: string, helpId?: string }) => ReactNode,
  stacked?: boolean,
  disabled?: boolean,
  className?: string,
  'data-testid'?: string,
}

/**
 * One setting: its name, an optional line of help under it, and its control at the end of the row
 * (or under the name, `stacked`, and always under it on a phone, so every row reads the same). For an on/off setting use `Switch`, which is already this row.
 */
export const SettingRow = ({ label, help, children, stacked = false, disabled = false, className, 'data-testid': testId }: SettingRowProps) => {
  const labelId = useId()
  const helpId = useId()

  return (
    <div
      data-slot="setting-row"
      data-testid={testId}
      className={cn('flex flex-col gap-xs', !stacked && 'sm:flex-row sm:items-center sm:justify-between sm:gap-x-m', className)}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-2xs">
        <span id={labelId} className={cn('type-body', disabled ? 'text-disabled' : 'text-text')}>{label}</span>
        {help && <span id={helpId} className="type-body-s text-text-soft">{help}</span>}
      </span>
      {children({ labelId, helpId: help ? helpId : undefined })}
    </div>
  )
}
