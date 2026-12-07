import { useContext, useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { useSelector } from 'react-redux'
import { Icon, WarningIcon, XIcon } from '@cardinalapps/branding/icon'
import { Spinner } from '@cardinalapps/branding/spinner'

import { RouterContext } from '../../../context/router'
import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useStrings } from '../../../hooks/useStrings'
import { appSelectors } from '../../../store/slices/app'
import { modalSelectors } from '../../../store/slices/modal'
import { settingsSelectors } from '../../../store/slices/settings'
import sync from '../../../store/slices/settings/thunks/sync'
import { gutter } from '../../shell/Layout'
import { pageArrival, pageTitle } from '../../shell/Page'

import { cn, ring } from '../recipes'
import strings from './i18n'
import { SETTINGS_PATH, useLeaveSettings } from './useOpenSettings'

export type SettingsTab = {
  // The tab's address under /settings, and its test ids: `settings-tab-<id>`, `settings-tab-panel-<id>`.
  id: string,
  name: string,
  // A heading drawn above this tab in the list, starting a group of tabs ("Global", "Music").
  section?: string,
  content: ReactNode,
}

export type SettingsPageProps = {
  title: string,
  tabs: SettingsTab[],
  // The app's own not-found page, for an address under /settings that names no tab.
  notFound: ReactNode,
  // The app's spacing above a page, where its shell doesn't give it.
  className?: string,
  'data-testid'?: string,
}

const link = cn(
  'relative flex min-h-[2.75rem] shrink-0 items-center whitespace-nowrap no-underline',
  'type-body text-text-soft hover:text-text aria-[current=page]:text-text',
  'transition-colors duration-fast ease-standard motion-reduce:transition-none',
  // A phone's row of tabs: the chosen one underlined in ink.
  'max-md:px-xs max-md:after:absolute max-md:after:inset-x-xs max-md:after:bottom-0 max-md:after:h-(--cb-rule-row) max-md:aria-[current=page]:after:bg-text',
  // A column of tabs: the chosen one on the hover surface with an ink rule at its start, as the app's sections are.
  'md:w-full md:px-xs md:hover:bg-surface-hover md:aria-[current=page]:bg-surface-hover',
  'md:before:absolute md:before:inset-y-0 md:before:start-0 md:before:w-(--cb-rule-row) md:aria-[current=page]:before:bg-text',
  ring,
  'focus-visible:-outline-offset-2',
)

const closeButton = cn(
  'ms-auto flex size-[2.75rem] shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0',
  'text-(length:--cb-type-title-font-size) text-text-soft hover:bg-surface-hover hover:text-text',
  'transition-colors duration-fast ease-standard motion-reduce:transition-none',
  ring,
)

// What takes Esc for itself while it has focus: a field, and a list or menu that is open.
const KEEPS_ESCAPE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="combobox"], [role="listbox"], [role="menu"], [role="menuitem"]'

/*
  Esc leaves the page only when nothing else could want it: the key was pressed on the page itself
  (a popup is drawn outside it), no control took it first, and no popup, dialog or recording is open.
  The shortcut recorder takes Esc in the capture phase and stops it, so a recording never gets here.
*/
const leavesOnEscape = (event: KeyboardEvent, page: HTMLElement | null) => {
  const target = event.target

  if (event.key !== 'Escape' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return false
  }

  if (!page || !(target instanceof Element) || (target !== document.body && !page.contains(target))) {
    return false
  }

  return !target.closest(KEEPS_ESCAPE)
    && !page.querySelector('[aria-haspopup][aria-expanded="true"], [role="combobox"][aria-expanded="true"], [data-recording]')
    && !document.querySelector('[data-popup-open], [aria-modal="true"], [role="dialog"][data-open], [role="alertdialog"][data-open]')
}

// Consecutive tabs under the section heading the first of them starts.
const groupsOf = (tabs: SettingsTab[]) => tabs.reduce<{ section?: string, tabs: SettingsTab[] }[]>((groups, tab) => {
  if (tab.section || !groups.length) {
    groups.push({ section: tab.section, tabs: [] })
  }
  groups[groups.length - 1].tabs.push(tab)

  return groups
}, [])

const SyncState = () => {
  const t = useStrings(strings)
  const syncing = useSelector(settingsSelectors.syncing)
  const syncError = useSelector(settingsSelectors.syncError)

  return (
    <span className="flex size-[2.75rem] shrink-0 items-center justify-center text-text-soft" data-testid="settings-sync">
      {syncError
        ? <Icon icon={WarningIcon} className="text-status-warning" aria-label={t('settings-page.sync-error')} role="img" />
        : syncing && <Spinner label={t('settings-page.syncing')} />}
    </span>
  )
}

/**
 * The app's settings as a page, for the route `/settings/*`: the tabs down the start side (a row
 * along the top on a phone) and the chosen one's settings beside them. Each tab is at
 * `/settings/<id>`; `/settings` goes to the first, and an id the app doesn't offer is its not-found
 * page. Moving between tabs replaces the address, so Back leaves settings for the page before it,
 * and so does the close button at the title's end, or Esc, which go to the app's home instead when
 * settings is where the app was opened. The account's settings are fetched again each time the page opens.
 */
export const SettingsPage = ({ title, tabs, notFound, className, 'data-testid': testId = 'settings-page' }: SettingsPageProps) => {
  const { Link, Navigate, useParams, location } = useContext(RouterContext)
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const leave = useLeaveSettings()
  const modalOpen = useSelector(modalSelectors.isOpen)
  const page = useRef<HTMLDivElement>(null)
  const app = useSelector(appSelectors.app)
  const heading = useId()
  const segment = (useParams()['*'] ?? '').replace(/\/$/, '')
  const active = tabs.find((tab) => tab.id === segment)
  const activeLink = useRef<HTMLAnchorElement>(null)

  // A phone's row scrolls sideways: keep the chosen tab in it.
  useEffect(() => {
    activeLink.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [active?.id])

  useEffect(() => {
    if (app) {
      void dispatch(sync(app))
    }
  }, [app, dispatch])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!modalOpen && leavesOnEscape(event, page.current)) {
        leave()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [leave, modalOpen])

  // The tabs replace the address, and keep its history state, so leaving still knows where to go.
  const state = location?.state

  if (!segment && tabs.length) {
    return <Navigate to={`${SETTINGS_PATH}/${tabs[0].id}`} state={state} replace />
  }

  if (!active) {
    return notFound
  }

  return (
    <div ref={page} data-testid={testId} className={cn('flex flex-col gap-s pb-xl md:gap-m', gutter, pageArrival, className)}>
      {/* As wide as the tabs and a tab's settings, so Close ends where the settings' own controls do. */}
      <header className="flex min-h-[2.75rem] items-center gap-xs md:max-w-[calc(14rem+var(--spacing-l)+40rem)]">
        <h1 className={pageTitle}>{title}</h1>
        <SyncState />
        <button type="button" onClick={leave} aria-label={t('settings-page.close')} className={closeButton} data-testid="settings-close">
          <Icon icon={XIcon} />
        </button>
      </header>
      <div className="flex max-w-[75rem] flex-col gap-m md:flex-row md:gap-l">
        <nav
          aria-label={title}
          className={cn(
            'flex shrink-0 overflow-x-auto',
            // On a phone the row stays at the top of the window, under a shell's fixed header if it has one.
            'max-md:sticky max-md:top-(--shell-header,0px) max-md:z-10 max-md:-mx-s max-md:px-s max-md:bg-ground-low',
            'max-md:border-x-0 max-md:border-t-0 max-md:border-b-(length:--cb-rule-row) max-md:border-solid max-md:border-rule',
            'md:w-[14rem] md:flex-col md:gap-m md:overflow-visible',
          )}
        >
          {groupsOf(tabs).map((group, index) => {
            const label = `${heading}-section-${index}`

            return (
              <div key={group.tabs[0].id} className="max-md:contents">
                {group.section && <p id={label} className="m-0 hidden px-xs pb-2xs type-label text-label md:block">{group.section}</p>}
                <ul aria-labelledby={group.section ? label : undefined} className="m-0 flex list-none p-0 max-md:contents md:flex-col">
                  {group.tabs.map((tab) => (
                    <li key={tab.id} className="flex shrink-0">
                      <Link
                        to={`${SETTINGS_PATH}/${tab.id}`}
                        replace
                        state={state}
                        ref={tab === active ? activeLink : undefined}
                        aria-current={tab === active ? 'page' : undefined}
                        className={link}
                        data-testid={`settings-tab-${tab.id}`}
                      >
                        {tab.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </nav>
        <section
          key={active.id}
          aria-labelledby={`${heading}-tab`}
          data-testid={`settings-tab-panel-${active.id}`}
          className="flex min-w-0 max-w-[40rem] flex-1 flex-col gap-s"
        >
          <h2 id={`${heading}-tab`} className="m-0 type-title text-text">{active.name}</h2>
          <div>{active.content}</div>
        </section>
      </div>
    </div>
  )
}
