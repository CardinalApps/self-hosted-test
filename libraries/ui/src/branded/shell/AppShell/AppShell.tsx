import { useEffect, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@cardinalapps/branding/icon'
import type { Glyph } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import { Backdrop } from '../../media/Backdrop'
import { focusRing, gutter, pageTop } from '../Layout'

import strings from './i18n'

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
  children?: ReactNode,
  'data-testid'?: string,
}

const MAIN = 'app-shell-main'

const useScrolled = () => {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return scrolled
}

/*
  The TV's tab slider as the page navigation. From tablet width up it's a glass pill in the header
  with a lighter thumb on the section on screen, and the focus colour on a focused tab; the thumb
  slides between sections where the browser can anchor it. On a phone the same links are a tab bar
  along the bottom, in reach of a thumb, with an icon over each label.
*/
const Nav = ({ items, label, onReselect }: { items: NavItem[], label: string, onReselect?: (id: string) => void }) => (
  <nav
    aria-label={label}
    data-testid="app-nav"
    className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:border-x-0 max-md:border-t-(length:--cb-rule-row) max-md:border-b-0 max-md:border-solid max-md:border-rule max-md:bg-ground-low/92 max-md:pb-[env(safe-area-inset-bottom)] max-md:backdrop-blur-md"
  >
    <ul className="relative m-0 grid list-none grid-flow-col auto-cols-fr p-0 md:flex md:rounded-[calc(infinity*1px)] md:border-solid md:border-(length:--cb-rule-row) md:border-rule md:bg-glass-strong md:p-[0.375rem]">
      <li
        aria-hidden="true"
        className="pointer-events-none absolute hidden rounded-[calc(infinity*1px)] bg-text/14 transition-[left,width] duration-fast ease-standard [position-anchor:--app-nav-active] [left:anchor(left)] [top:anchor(top)] [width:anchor-size(width)] [height:anchor-size(height)] motion-reduce:transition-none md:supports-[anchor-name:--a]:block"
      />
      {items.map((item) => (
        <li key={item.id} className="relative">
          <Link
            to={item.to}
            aria-current={item.active ? 'page' : undefined}
            onClick={(event: MouseEvent) => {
              if (item.atRoot) {
                event.preventDefault()
                window.scrollTo({ top: 0 })
                onReselect?.(item.id)
              }
            }}
            data-testid={`nav-tab-${item.id}`}
            className={[
              'flex flex-col items-center gap-[0.125rem] py-2xs font-text text-(length:--cb-type-label-font-size) font-medium no-underline',
              'md:h-[3rem] md:flex-row md:rounded-[calc(infinity*1px)] md:px-s md:py-0 md:text-(length:--cb-type-title-font-size) md:font-semibold md:whitespace-nowrap 2xl:h-[3.75rem] 2xl:px-[1.875rem] 2xl:text-(length:--cb-type-heading-font-size)',
              'transition-colors duration-fast ease-standard',
              item.active ? 'text-text md:bg-text/14 md:[anchor-name:--app-nav-active] md:supports-[anchor-name:--a]:bg-transparent' : 'text-text-soft hover:text-text',
              `${focusRing} max-md:rounded-thumbnail max-md:focus-visible:-outline-offset-2 md:focus-visible:bg-focus md:focus-visible:text-ground md:focus-visible:shadow-glow-focus md:focus-visible:outline-none`,
            ].join(' ')}
          >
            <Icon icon={item.icon} className="text-(length:--cb-type-heading-font-size) md:hidden" />
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  </nav>
)

/*
  The signed-in app's frame: the brand's ground and glow, a header pinned over the top of the page
  with the app's mark, its sections and the user menu, and the page below it. Once the page is
  scrolled the header takes a surface of its own, so what passes under it doesn't show through.
*/
export const AppShell = ({ brand, aside, nav, navLabel, onReselect, chrome = true, children, 'data-testid': testId }: AppShellProps) => {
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
          <header
            data-slot="app-header"
            data-scrolled={scrolled || undefined}
            className={`fixed inset-x-0 top-0 z-10 grid grid-cols-[1fr_auto] items-center gap-s py-xs transition-[background-color,backdrop-filter] duration-base ease-standard md:grid-cols-[1fr_auto_1fr] md:py-s 2xl:py-m ${scrolled ? 'bg-ground-low/88 backdrop-blur-md' : ''} ${gutter}`}
          >
            <div className="flex min-w-0 items-center">{brand}</div>
            <Nav items={nav} label={navLabel} onReselect={onReselect} />
            <div className="flex items-center justify-end">{aside}</div>
          </header>
        </>
      )}
      <main id={MAIN} tabIndex={-1} className={`flex flex-1 flex-col outline-none ${chrome ? `${pageTop} pb-xl max-md:pb-[calc(var(--cb-space-xl)+var(--cb-space-l))]` : ''}`}>
        {children}
      </main>
    </div>
  )
}
