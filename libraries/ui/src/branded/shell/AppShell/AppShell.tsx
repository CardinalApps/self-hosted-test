import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import { Backdrop } from '../../media/Backdrop'
import { focusRing, gutter, pageTop } from '../Layout'
import { SidebarShell } from './SidebarShell'
import { reselect } from './nav'
import type { NavItem } from './nav'
import { MAIN, useScrolled } from './scroll'
import strings from './i18n'

export type { NavItem } from './nav'

export type AppShellProps = {
  // The app's mark at the header's start.
  brand: ReactNode,
  // At the header's end: the user menu.
  aside?: ReactNode,
  nav: NavItem[],
  // Names the navigation for assistive technology.
  navLabel: string,
  // The section already on screen at its own page was chosen again: start it over.
  onReselect?: (id: string) => void,
  // Off for a full-screen page: no header or navigation.
  chrome?: boolean,
  /*
    `tabs`, the TV's: the sections as a pill in the header, a tab bar on a phone. `sidebar`, a
    desktop app's: the sections down the start side, a tab bar below `lg`, and room for a player.
  */
  layout?: 'tabs' | 'sidebar',
  // Sidebar layout: the bar along the bottom of the window (the audio player).
  player?: ReactNode,
  // Sidebar layout: a column at the end side (the playback sidebar), shown while `sideOpen`.
  side?: ReactNode,
  sideOpen?: boolean,
  // The column floats over the page, inset, instead of standing beside it.
  sideFloating?: boolean,
  // Names the column for assistive technology.
  sideLabel?: string,
  // Sidebar layout: the sections as a narrow column of glyphs.
  navCollapsed?: boolean,
  // Sidebar layout: a button at the column's foot that collapses and expands it.
  onToggleNav?: () => void,
  children?: ReactNode,
  'data-testid'?: string,
}

/*
  The TV's tab slider as the page navigation. From tablet width up it's a glass pill in the header
  with a lighter thumb on the section on screen, and the focus colour on a focused tab; the thumb
  slides between sections where the browser can anchor it. Once the page is scrolled the pill stays
  at the top of the window and casts a shadow on what passes under it. On a phone the same links are
  a tab bar along the bottom, in reach of a thumb, with an icon over each label.
*/
const Nav = ({ items, label, scrolled, onReselect }: { items: NavItem[], label: string, scrolled: boolean, onReselect?: (id: string) => void }) => (
  <nav
    aria-label={label}
    data-testid="app-nav"
    className="pointer-events-auto max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:border-x-0 max-md:border-t-(length:--cb-rule-row) max-md:border-b-0 max-md:border-solid max-md:border-rule max-md:bg-ground-low/92 max-md:pb-[env(safe-area-inset-bottom)] max-md:backdrop-blur-md"
  >
    <ul className={`relative m-0 grid list-none grid-flow-col auto-cols-fr p-0 md:flex md:rounded-[calc(infinity*1px)] md:border-solid md:border-(length:--cb-rule-row) md:border-rule md:p-[calc(var(--cb-space-2xs)/2)] md:backdrop-blur-md md:transition-[background-color,box-shadow] md:duration-base md:ease-standard motion-reduce:transition-none ${scrolled ? 'md:bg-surface-raised/92 md:shadow-raised-m' : 'md:bg-glass-strong'}`}>
      <li
        aria-hidden="true"
        className="pointer-events-none absolute hidden rounded-[calc(infinity*1px)] bg-text/14 transition-[left,width] duration-fast ease-standard [position-anchor:--app-nav-active] [left:anchor(left)] [top:anchor(top)] [width:anchor-size(width)] [height:anchor-size(height)] motion-reduce:transition-none md:supports-[anchor-name:--a]:block"
      />
      {items.map((item) => (
        <li key={item.id} className="relative">
          <Link
            to={item.to}
            aria-current={item.active ? 'page' : undefined}
            onClick={reselect(item, onReselect)}
            data-testid={`nav-tab-${item.id}`}
            className={[
              'flex flex-col items-center gap-[0.125rem] py-2xs font-text text-(length:--cb-type-label-font-size) font-medium no-underline',
              'md:flex-row md:rounded-[calc(infinity*1px)] md:px-s md:py-2xs md:text-(length:--cb-type-body-s-font-size) md:leading-[1.25] md:font-semibold md:whitespace-nowrap',
              'transition-colors duration-fast ease-standard',
              item.active ? 'text-text md:bg-text/14 md:[anchor-name:--app-nav-active] md:supports-[anchor-name:--a]:bg-transparent' : 'text-text-soft hover:text-text',
              `${focusRing} max-md:rounded-thumbnail max-md:focus-visible:-outline-offset-2 md:focus-visible:bg-focus md:focus-visible:text-ground md:focus-visible:shadow-glow-focus md:focus-visible:outline-none`,
            ].join(' ')}
          >
            <Icon icon={item.icon} className="text-(length:--cb-type-title-font-size) md:hidden" />
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  </nav>
)

// The header's row: the mark, the navigation and the user menu share its height, so they line up.
const bar = 'box-content flex h-[3.25rem] items-center pt-s md:pt-m'

/*
  The signed-in app's frame: the brand's ground and glow, a header across the top of the page with
  the app's mark, its sections and the user menu, and the page below it. The mark and the user menu
  scroll away with the page. The navigation alone stays, a step closer to the window's edge than it
  rests at.
*/
export const AppShell = (props: AppShellProps) => (
  props.layout === 'sidebar' ? <SidebarShell {...props} /> : <TabsShell {...props} />
)

const TabsShell = ({ brand, aside, nav, navLabel, onReselect, chrome = true, children, 'data-testid': testId }: AppShellProps) => {
  const t = useStrings(strings)
  const scrolled = useScrolled()

  return (
    <div data-slot="app-shell" data-testid={testId} className="relative isolate flex min-h-dvh flex-col text-text-body">
      <Backdrop fixed />
      {chrome && (
        <>
          <a href={`#${MAIN}`} className={`sr-only z-30 rounded-card bg-surface-raised p-xs text-text focus:not-sr-only focus:fixed focus:p-xs focus:start-s focus:top-s ${focusRing}`}>
            {t('app-shell.skip')}
          </a>
          <header className="contents">
            <div data-slot="app-header" className={`absolute start-0 top-0 z-10 min-w-0 ${bar} ${gutter}`}>{brand}</div>
            <div className="z-10 md:sticky md:top-[calc(var(--cb-space-xs)-var(--cb-space-m))] md:h-0">
              <div data-slot="app-pinned" data-scrolled={scrolled || undefined} className={`pointer-events-none md:justify-center ${bar} max-md:h-0 max-md:pt-0`}>
                {nav.length > 0 && <Nav items={nav} label={navLabel} scrolled={scrolled} onReselect={onReselect} />}
              </div>
            </div>
            <div className={`absolute end-0 top-0 z-10 ${bar} ${gutter}`}>{aside}</div>
          </header>
        </>
      )}
      <main id={MAIN} tabIndex={-1} className={`flex flex-1 flex-col outline-none ${chrome ? `${pageTop} pb-xl max-md:pb-[calc(var(--cb-space-xl)+var(--cb-space-l))]` : ''}`}>
        {children}
      </main>
    </div>
  )
}
