import { forwardRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon } from '@cardinalapps/branding/icon'
import type { Glyph } from '@cardinalapps/branding/icon'

import { focusRing } from '../../Layout'

// A control in the header's end: a square the size of a fingertip, its glyph at the title's size.
export const headerButton = `relative flex size-[2.75rem] shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-(length:--cb-type-title-font-size) text-text-body transition-colors duration-fast ease-standard hover:bg-surface-hover aria-pressed:bg-surface-hover aria-pressed:text-text data-popup-open:bg-surface-hover data-popup-open:text-text motion-reduce:transition-none ${focusRing}`

export type HeaderButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: Glyph,
  // The button's accessible name; there are no visible words.
  label: string,
  // A small ink dot at the corner: something here wants a look.
  marked?: boolean,
  children?: ReactNode,
}

/*
  An icon button for the header. Popover and menu triggers render it, so it forwards its ref and
  the props they add.
*/
export const HeaderButton = forwardRef<HTMLButtonElement, HeaderButtonProps>(({ icon, label, marked = false, className = '', children, ...props }, ref) => (
  <button ref={ref} type="button" aria-label={label} className={`${headerButton} ${className}`} {...props}>
    <Icon icon={icon} />
    {marked && <span aria-hidden="true" data-slot="header-mark" className="absolute top-[0.625rem] end-[0.625rem] size-[0.4375rem] rounded-circle bg-text" />}
    {children}
  </button>
))

HeaderButton.displayName = 'HeaderButton'
