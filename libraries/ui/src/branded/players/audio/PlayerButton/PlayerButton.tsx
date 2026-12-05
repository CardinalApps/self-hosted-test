import { forwardRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon } from '@cardinalapps/branding/icon'
import type { Glyph } from '@cardinalapps/branding/icon'

import { cn } from '../../../forms/recipes'
import { focusRing } from '../../../shell/Layout'

type PlayerButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> & {
  icon: Glyph,
  label: string,
  // `main`: the transport's three, in ink and larger; `quiet`: everything else, soft until hovered.
  tone?: 'main' | 'quiet',
  // A setting that is on: in ink, with an ink rule under the glyph, the way a selected row is marked.
  on?: boolean,
  size?: 's' | 'm' | 'l',
  // Drawn in the glyph's place, such as a spinner while the button waits.
  busy?: ReactNode,
  'data-testid'?: string,
}

/*
  One of the player's buttons: a glyph with an accessible name, a square target the size of a
  fingertip, the hover ground behind it. Nothing in the bar is red but the progress.
*/
export const PlayerButton = forwardRef<HTMLButtonElement, PlayerButtonProps>(({ icon, label, tone = 'quiet', on = false, size = 'm', busy, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    aria-label={label}
    title={label}
    className={cn(
      'relative flex shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0',
      'transition-colors duration-fast ease-standard motion-reduce:transition-none hover:bg-surface-hover',
      'disabled:cursor-not-allowed disabled:text-disabled disabled:hover:bg-transparent',
      { s: 'size-[2rem] text-[1rem]', m: 'size-[2.5rem] text-[1.25rem]', l: 'size-[3rem] text-[1.75rem]' }[size],
      tone === 'main' || on ? 'text-text' : 'text-text-soft hover:text-text',
      on && 'after:absolute after:inset-x-[0.75rem] after:bottom-[0.375rem] after:h-(--cb-rule-row) after:bg-text',
      focusRing,
      className,
    )}
    aria-busy={busy ? true : undefined}
    {...props}
  >
    {busy ?? <Icon icon={icon} />}
  </button>
))

PlayerButton.displayName = 'PlayerButton'
