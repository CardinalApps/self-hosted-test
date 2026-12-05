import { useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Link } from 'react-router-dom'
import { Icon, CaretLeftIcon, CaretRightIcon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import { useOpenOnLoad } from '../../players/audio/usePlaybackSidebarState'
import { focusRing } from '../Layout'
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
  takes room at all at the current width. Returns the height, 0 while the element draws nothing.
*/
const useHeightVar = (el: RefObject<HTMLElement | null>, name: string, when?: string) => {
  const [measured, setMeasured] = useState(0)

  useLayoutEffect(() => {
    const root = document.documentElement
    const query = when && typeof window.matchMedia === 'function' ? window.matchMedia(when) : null
    const measure = () => {
      const height = el.current && (!query || query.matches) ? el.current.offsetHeight : 0
      root.style.setProperty(name, `${height}px`)
      setMeasured(height)
    }
    measure()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    if (el.current) {
      observer?.observe(el.current)
    }
    query?.addEventListener('change', measure)

    return () => {
      observer?.disconnect()
      query?.removeEventListener('change', measure)
      root.style.removeProperty(name)
    }
  }, [el, name, when])

  return measured
}

/*
  Past a laptop's width the shell is one frame centred in the window: the sections, a page at its
  measure (75rem, as `pageMeasure` holds it) with its gutters, and the room a docked or floating
  column takes, so the column stays inside the frame. `--shell-inset` is the space either side of
  the frame. The header, player bar and their rules still run the window's width; only what is in
  them keeps to the frame. Up to 90rem nothing moves.
*/
const frame = [
  '[--shell-frame:calc(var(--shell-sidebar)+75rem+2*var(--shell-gutter)+var(--shell-side-room))]',
  '[--shell-inset:0px] min-[90.0625rem]:[--shell-inset:max(0px,calc((100%_-_var(--shell-frame))/2))]',
].join(' ')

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
const Sections = ({ items, label, onReselect, navRef, ruled, collapsed, onToggle }: {
  items: NavItem[],
  label: string,
  onReselect?: (id: string) => void,
  navRef: RefObject<HTMLElement | null>,
  ruled: boolean,
  collapsed: boolean,
  onToggle?: () => void,
}) => {
  const t = useStrings(strings)

  return (
    <nav
      ref={navRef}
      aria-label={label}
      data-testid="app-nav"
      data-collapsed={collapsed || undefined}
      className={[
        'fixed z-(--layer-header)',
        'max-lg:inset-x-0 max-lg:bottom-0 max-lg:glass-ground max-lg:pb-[env(safe-area-inset-bottom)]',
        ruled ? 'max-lg:border-x-0 max-lg:border-t-(length:--cb-rule-row) max-lg:border-b-0 max-lg:border-solid max-lg:border-divider' : '',
        'lg:start-(--shell-inset) lg:top-(--shell-header) lg:bottom-(--shell-player,0px) lg:flex lg:w-(--shell-sidebar) lg:flex-col lg:justify-between lg:overflow-y-auto lg:p-s',
        collapsed ? 'lg:px-xs' : '',
      ].join(' ')}
    >
      <ul className="m-0 grid list-none grid-flow-col auto-cols-fr p-0 lg:flex lg:flex-col">
        {items.map((entry) => (
          <li key={entry.id}>
            <Link
              to={entry.to}
              aria-current={entry.active ? 'page' : undefined}
              aria-label={collapsed ? entry.label : undefined}
              title={collapsed ? entry.label : undefined}
              onClick={reselect(entry, onReselect)}
              data-testid={`nav-tab-${entry.id}`}
              className={`${item} ${collapsed ? 'lg:justify-center lg:px-0' : ''} ${entry.active ? 'text-text lg:bg-surface-hover lg:before:bg-text' : 'text-text-soft hover:text-text lg:text-text-body'}`}
            >
              <Icon icon={entry.icon} className="text-(length:--cb-type-title-font-size) lg:text-[1.25em]" />
              <span className={collapsed ? 'lg:sr-only' : ''}>{entry.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? t('app-shell.nav.expand') : t('app-shell.nav.collapse')}
          aria-expanded={!collapsed}
          data-testid="app-nav-toggle"
          className={`hidden size-[2.75rem] cursor-pointer items-center justify-center self-start border-0 bg-transparent p-0 text-(length:--cb-type-title-font-size) text-text-soft transition-colors duration-fast ease-standard hover:bg-surface-hover hover:text-text motion-reduce:transition-none lg:flex ${collapsed ? 'lg:self-center' : ''} ${focusRing}`}
        >
          <Icon icon={collapsed ? CaretRightIcon : CaretLeftIcon} />
        </button>
      )}
    </nav>
  )
}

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
  navCollapsed = false,
  onToggleNav,
  children,
  'data-testid': testId,
}: AppShellProps) => {
  const t = useStrings(strings)
  const scrolled = useScrolled()
  const navRef = useRef<HTMLElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const playerRef = useRef<HTMLDivElement>(null)
  useHeightVar(headerRef, '--shell-top')
  useHeightVar(navRef, '--shell-tabs', `not ${SIDEBAR_FROM}`)
  const playerHeight = useHeightVar(playerRef, '--shell-player')
  // A column already open when the app loads is in place at once; opened later, it fades in.
  const sideOnLoad = useOpenOnLoad(sideOpen)

  const docked = chrome && sideOpen && !sideFloating
  const floating = chrome && sideOpen && sideFloating

  return (
    <div
      data-slot="app-shell"
      data-layout="sidebar"
      data-testid={testId}
      className={[
        'relative isolate flex min-h-dvh flex-col bg-ground text-text-body',
        '[--shell-header:var(--cb-space-xl)] [--shell-side:22rem]',
        navCollapsed ? '[--shell-sidebar:4rem]' : '[--shell-sidebar:15rem]',
        '[--shell-bottom:calc(var(--shell-tabs,0px)+var(--shell-player,0px))]',
        '[--shell-gutter:var(--cb-space-s)] md:[--shell-gutter:var(--cb-space-m)] lg:[--shell-gutter:var(--cb-space-l)] 2xl:[--shell-gutter:var(--cb-space-xl)]',
        docked ? '[--shell-side-room:var(--shell-side)]' : floating ? '[--shell-side-room:calc(var(--shell-side)+var(--cb-space-s))]' : '[--shell-side-room:0px]',
        frame,
      ].join(' ')}
    >
      {chrome && (
        <>
          <a href={`#${MAIN}`} className={`sr-only z-(--layer-toast) bg-surface-raised p-xs text-text focus:not-sr-only focus:fixed focus:start-s focus:top-s focus:p-xs ${focusRing}`}>
            {t('app-shell.skip')}
          </a>
          <header
            ref={headerRef}
            data-slot="app-header"
            data-scrolled={scrolled || undefined}
            className={[
              'fixed inset-x-0 top-0 z-(--layer-header) flex h-(--shell-header) items-center gap-s frost-ground',
              'border-x-0 border-t-0 border-b-(length:--cb-rule-row) border-solid transition-[border-color] duration-base ease-standard motion-reduce:transition-none',
              scrolled ? 'border-divider' : 'border-transparent',
              'ps-(--shell-gutter) pe-[calc(var(--shell-inset)+var(--shell-gutter))] lg:ps-(--shell-inset)',
            ].join(' ')}
          >
            <div className={`@container flex min-w-0 flex-1 items-center lg:ps-[calc(var(--cb-space-s)+var(--cb-space-xs))] ${navCollapsed ? '' : 'lg:w-(--shell-sidebar) lg:flex-none'}`}>{brand}</div>
            <div className="ms-auto flex flex-none items-center justify-end gap-2xs md:gap-xs">{aside}</div>
          </header>
          <Sections items={nav} label={navLabel} onReselect={onReselect} navRef={navRef} ruled={playerHeight === 0} collapsed={navCollapsed} onToggle={onToggleNav} />
        </>
      )}
      <main
        id={MAIN}
        tabIndex={-1}
        className={[
          'isolate flex flex-1 flex-col outline-none',
          chrome ? 'pt-(--shell-header) pb-(--shell-bottom) lg:ps-[calc(var(--shell-inset)+var(--shell-sidebar))] lg:pe-[calc(var(--shell-inset)+var(--shell-side-room))]' : '',
        ].join(' ')}
      >
        {children}
      </main>
      {chrome && player && (
        <div ref={playerRef} data-slot="app-player" className="fixed inset-x-0 bottom-(--shell-tabs,0px) z-(--layer-player) [&>*]:px-[calc(var(--shell-inset)+var(--shell-gutter))]">
          {player}
        </div>
      )}
      {chrome && side && sideOpen && (
        <aside
          aria-label={sideLabel}
          data-slot="app-side"
          data-floating={sideFloating || undefined}
          className={[
            'fixed z-(--layer-side) flex flex-col overflow-hidden',
            'top-(--shell-header) bottom-(--shell-bottom) end-0 w-full lg:w-(--shell-side)',
            sideFloating
              ? 'lg:top-[calc(var(--shell-header)+var(--cb-space-s))] lg:bottom-[calc(var(--shell-bottom)+var(--cb-space-s))] lg:end-[calc(var(--shell-inset)+var(--cb-space-s))] glass-surface-raised lg:border-solid lg:border-(length:--cb-rule-row) lg:border-rule'
              : 'bg-ground lg:end-(--shell-inset) lg:border-y-0 lg:border-e-0 lg:border-s-(length:--cb-rule-row) lg:border-solid lg:border-divider',
            sideOnLoad.current ? '' : 'transition-[opacity,translate] duration-base ease-standard starting:opacity-0 starting:translate-x-s motion-reduce:transition-none',
          ].join(' ')}
        >
          {side}
        </aside>
      )}
    </div>
  )
}
