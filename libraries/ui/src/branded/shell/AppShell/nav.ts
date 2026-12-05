import type { MouseEvent } from 'react'
import type { Glyph } from '@cardinalapps/branding/icon'

export type NavItem = {
  id: string,
  label: string,
  to: string,
  // Shown in the phone's tab bar, above the label.
  icon: Glyph,
  // The page on screen is in this section.
  active: boolean,
  // The page on screen is this section's own page, not one opened from it.
  atRoot: boolean,
}

/*
  A section chosen again while its own page is on screen: back to the top, and the app may start the
  page over.
*/
export const reselect = (item: NavItem, onReselect?: (id: string) => void) => (event: MouseEvent) => {
  if (item.atRoot) {
    event.preventDefault()
    window.scrollTo({ top: 0 })
    onReselect?.(item.id)
  }
}

