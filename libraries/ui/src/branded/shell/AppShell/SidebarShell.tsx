import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import { focusRing, gutter } from '../Layout'
import type { AppShellProps } from './AppShell'
import { reselect } from './nav'
import type { NavItem } from './nav'
import { MAIN, useScrolled } from './scroll'
import strings from './i18n'

// Below this the sections are a tab bar along the bottom; from it up, a column down the start side.
const SIDEBAR_FROM = '(width >= 64rem)'

/*
  Keeps a custom property on <html> at an element's height, so the page, the other fixed parts and
  what portals into <body> (toasts, popouts) leave room for it. `when` says whether the element
  takes room at all at the current width.
*/
const useHeightVar = (el: RefObject<HTMLElement | null>, name: string, when?: string) => {
  useLayoutEffect(() => {
    const root = document.documentElement
    const query = when ? window.matchMedia(when) : null
    const measure = () => {
      const height = el.current && (!query || query.matches) ? el.current.offsetHeight : 0
      root.style.setProperty(name, `${height}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (el.current) {
      observer.observe(el.current)
    }
    query?.addEventListener('change', measure)

    return () => {
      observer.disconnect()
      query?.removeEventListener('change', measure)
      root.style.removeProperty(name)
    }
  }, [el, name, when])
}

const item = [
  'relative flex items-center gap-xs no-underline transition-colors duration-fast ease-standard motion-reduce:transition-none',
  // A phone's tab: the icon over its label.
  'max-lg:flex-col max-lg:gap-[0.125rem] max-lg:py-2xs max-lg:font-text max-lg:text-(length:--cb-type-label-font-size)',
  // A row in the column, marked by an ink rule at its start while its section is on screen.
  'lg:px-xs lg:py-xs lg:type-body lg:hover:bg-surface-hover',
  'lg:before:absolute lg:before:inset-y-0 lg:before:start-0 lg:before:w-(--cb-rule-row)',
  `${focusRing} focus-visible:-outline-offset-2`,
].join(' ')

// `ruled`: a rule along the tab bar's top, which a player bar sitting on it already draws.
const Sections = ({ items, label, onReselect, navRef, ruled }: { items: NavItem[], label: string, onReselect?: (id: string) => void, navRef: RefObject<HTMLElement | null>, ruled: boolean }) => (
  <nav
    ref={navRef}
    aria-label={label}
    data-testid="app-nav"
    className={[
      'fixed z-20',
      'max-lg:inset-x-0 max-lg:bottom-0 max-lg:glass-ground max-lg:pb-[env(safe-area-inset-bottom)]',
      ruled ? 'max-lg:border-x-0 max-lg:border-t-(length:--cb-rule-row) max-lg:border-b-0 max-lg:border-solid max-lg:border-rule' : '',
      'lg:start-0 lg:top-(--shell-header) lg:bottom-(--shell-player,0px) lg:w-(--shell-sidebar) lg:overflow-y-auto lg:p-s',
    ].join(' ')}
  >
    <ul className="m-0 grid list-none grid-flow-col auto-cols-fr p-0 lg:flex lg:flex-col">
      {items.map((entry) => (
        <li key={entry.id}>
          <Link
            to={entry.to}
            aria-current={entry.active ? 'page' : undefined}
            onClick={reselect(entry, onReselect)}
            data-testid={`nav-tab-${entry.id}`}
            className={`${item} ${entry.active ? 'text-text lg:bg-surface-hover lg:before:bg-text' : 'text-text-soft hover:text-text lg:text-text-body'}`}
          >
            <Icon icon={entry.icon} className="text-(length:--cb-type-title-font-size) lg:text-[1.25em]" />
            {entry.label}
          </Link>
        </li>
      ))}
    </ul>
  </nav>
)

/*
  A desktop app's frame, for an app you keep open (Music): the header across the top with the app's
  mark and the user menu, the sections down the start side (a tab bar along the bottom of a phone),
  a player bar along the bottom of the window, and a column at the end side that stands beside the
  page or floats over it. The page scrolls the window, under the header and over the player's room.
  The header, the player and a floating column are glass when the setting is on; nothing else is.
*/
export const SidebarShell = ({
  brand,
  aside,
  nav,
  navLabel,
  onReselect,
  chrome = true,
  player,
  side,
  sideOpen = false,
  sideFloating = false,
  sideLabel,
  children,
  'data-testid': testId,
}: AppShellProps) => {
  const t = useStrings(strings)
  const scrolled = useScrolled()
  const navRef = useRef<HTMLElement>(null)
  const playerRef = useRef<HTMLDivElement>(null)
  useHeightVar(navRef, '--shell-tabs', `not ${SIDEBAR_FROM}`)
  useHeightVar(playerRef, '--shell-player')

  const docked = chrome && sideOpen && !sideFloating

  return (
    <div
      data-slot="app-shell"
      data-layout="sidebar"
      data-testid={testId}
      className={[
        'relative isolate flex min-h-dvh flex-col bg-ground text-text-body',
        '[--shell-header:var(--cb-space-xl)] [--shell-sidebar:15rem] [--shell-side:22rem]',
        '[--shell-bottom:calc(var(--shell-tabs,0px)+var(--shell-player,0px))]',
      ].join(' ')}
    >
      {chrome && (
        <>
          <a href={`#${MAIN}`} className={`sr-only z-30 bg-surface-raised p-xs text-text focus:not-sr-only focus:fixed focus:start-s focus:top-s focus:p-xs ${focusRing}`}>
            {t('app-shell.skip')}
          </a>
          <header
            data-slot="app-header"
            data-scrolled={scrolled || undefined}
            className={[
              'fixed inset-x-0 top-0 z-20 flex h-(--shell-header) items-center gap-s glass-ground',
              'border-x-0 border-t-0 border-b-(length:--cb-rule-row) border-solid transition-[border-color] duration-base ease-standard motion-reduce:transition-none',
              scrolled ? 'border-rule' : 'border-transparent',
              gutter,
              'lg:ps-0',
            ].join(' ')}
          >
            <div className="flex min-w-0 flex-1 items-center lg:w-(--shell-sidebar) lg:flex-none lg:ps-[calc(var(--cb-space-s)+var(--cb-space-xs))]">{brand}</div>
            <div className="flex flex-1 items-center justify-end gap-xs">{aside}</div>
          </header>
          <Sections items={nav} label={navLabel} onReselect={onReselect} navRef={navRef} ruled={!player} />
        </>
      )}
      <main
        id={MAIN}
        tabIndex={-1}
        className={[
          'flex flex-1 flex-col outline-none',
          chrome ? 'pt-(--shell-header) pb-(--shell-bottom) lg:ps-(--shell-sidebar)' : '',
          docked ? 'lg:pe-(--shell-side)' : '',
        ].join(' ')}
      >
        {children}
      </main>
      {chrome && player && (
        <div ref={playerRef} data-slot="app-player" className="fixed inset-x-0 bottom-(--shell-tabs,0px) z-20">
          {player}
        </div>
      )}
      {chrome && side && sideOpen && (
        <aside
          aria-label={sideLabel}
          data-slot="app-side"
          data-floating={sideFloating || undefined}
          className={[
            'fixed z-10 flex flex-col overflow-hidden',
            'top-(--shell-header) bottom-(--shell-bottom) end-0 w-full lg:w-(--shell-side)',
            sideFloating
              ? 'lg:top-[calc(var(--shell-header)+var(--cb-space-s))] lg:bottom-[calc(var(--shell-bottom)+var(--cb-space-s))] lg:end-s glass-surface-raised lg:border-solid lg:border-(length:--cb-rule-row) lg:border-rule'
              : 'bg-ground lg:border-y-0 lg:border-e-0 lg:border-s-(length:--cb-rule-row) lg:border-solid lg:border-rule',
            'transition-[opacity,translate] duration-base ease-standard starting:opacity-0 starting:translate-x-s motion-reduce:transition-none',
          ].join(' ')}
        >
          {side}
        </aside>
      )}
    </div>
  )
}
