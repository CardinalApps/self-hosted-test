import type { ComponentProps } from 'react'
import { Icon } from '@cardinalapps/branding/icon'

export type GlyphCircleProps = {
  icon: ComponentProps<typeof Icon>['icon'],
  // Glass inside the ring, as the brand draws a guest or local account's avatar.
  filled?: boolean,
}

// A row's glyph in a ring, sized like the avatar beside it.
export const GlyphCircle = ({ icon, filled = false }: GlyphCircleProps) => (
  <span
    className={`grid size-[2em] shrink-0 place-items-center rounded-circle border-(length:--cb-rule-row) border-solid border-rule text-text${filled ? ' bg-glass' : ''}`}
    aria-hidden="true"
  >
    <Icon icon={icon} />
  </span>
)
