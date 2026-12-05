import { Fragment, useRef, useSyncExternalStore } from 'react'
import type { KeyboardEvent } from 'react'
import type { ReactNode } from 'react'
import { useSelector } from 'react-redux'
import { Dialog } from '@base-ui/react/dialog'
import { Tabs } from '@base-ui/react/tabs'
import { Icon, WarningIcon, XIcon } from '@cardinalapps/branding/icon'
import { Spinner } from '@cardinalapps/branding/spinner'

import { useStrings } from '../../../hooks/useStrings'
import { settingsSelectors } from '../../../store/slices/settings'

import { cn, ring } from '../recipes'
import strings from './i18n'
import { useIsDrawingLayer, useSettingsPanelState, useSyncOnOpen } from './useSettingsPanel'

export type SettingsTab = {
  // Names the tab's test id: `settings-tab-<id>`.
  id: string,
  name: string,
  // A heading drawn above this tab in the list, starting a group of tabs ("Global", "Music").
  section?: string,
  content: ReactNode,
}

export type SettingsPanelProps = {
  title: string,
  tabs: SettingsTab[],
  'data-testid'?: string,
}

const wide = '(min-width: 48rem)'

const subscribeWide = (listener: () => void) => {
  const query = matchMedia(wide)
  query.addEventListener('change', listener)

  return () => query.removeEventListener('change', listener)
}

const useWide = () => useSyncExternalStore(subscribeWide, () => matchMedia(wide).matches, () => true)

// Its top edge at each stop: under the window's top, half way, and only the panel's header showing.
const stops = [
  'top-xs md:top-l',
  'top-[45dvh]',
  'top-[calc(100dvh-4.5rem)]',
]

const iconButton = cn(
  'flex size-[2.75rem] shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0',
  'text-(length:--cb-type-title-font-size) text-text-soft hover:bg-surface-hover hover:text-text',
  'transition-colors duration-fast ease-standard motion-reduce:transition-none',
  'disabled:cursor-not-allowed disabled:text-disabled disabled:hover:bg-transparent',
  ring,
)

// One quiet handle for the three heights, in place of a pair of chevrons.
const grabber = cn(
  'group mx-auto mt-2xs flex h-[1.5rem] w-[4rem] cursor-pointer items-center justify-center border-0 bg-transparent p-0',
  ring,
)

const tabbable = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const tab = cn(
  'relative flex shrink-0 cursor-pointer items-center border-0 bg-transparent text-start whitespace-nowrap no-underline',
  'type-body text-text-soft hover:text-text data-active:text-text',
  'transition-colors duration-fast ease-standard motion-reduce:transition-none',
  // A phone's row of tabs: the chosen one underlined in ink.
  'max-md:px-xs max-md:py-2xs max-md:after:absolute max-md:after:inset-x-xs max-md:after:bottom-0 max-md:after:h-(--cb-rule-row) max-md:data-active:after:bg-text',
  // A column of tabs: the chosen one on the hover surface with an ink rule at its start, as the app's sections are.
  'md:w-full md:px-xs md:py-xs md:hover:bg-surface-hover md:data-active:bg-surface-hover',
  'md:before:absolute md:before:inset-y-0 md:before:start-0 md:before:w-(--cb-rule-row) md:data-active:before:bg-text',
  ring,
  'focus-visible:-outline-offset-2',
)

/**
 * The settings panel: a sheet that rises from the bottom of the window with the settings in tabs.
 * It rests at one of three heights (nearly the whole window, half, or just its header) so the app
 * stays in view while a setting changes it; its handle moves it between them (a press goes to the
 * next, Up and Down step). At the highest stop the app behind is dimmed and can't be clicked, and
 * Tab stays inside the panel. Esc closes it, after anything open inside it. It opens on the tab it
 * was last on, with focus on that tab.
 *
 * Mount it once at the app's root; it opens from the layout slice (`setSettingsPanelOpen`), which
 * the user menu and the open-settings shortcut set.
 */
export const SettingsPanel = ({ title, tabs, 'data-testid': testId = 'settings-panel' }: SettingsPanelProps) => {
  const t = useStrings(strings)
  const drawing = useIsDrawingLayer()
  const { open, stop, tab: active, setTab, step, close } = useSettingsPanelState(tabs.length)
  const syncing = useSelector(settingsSelectors.syncing)
  const syncError = useSelector(settingsSelectors.syncError)
  const isWide = useWide()
  useSyncOnOpen(open && drawing)
  const activeTab = useRef<HTMLButtonElement>(null)

  // While the scrim blocks the app, Tab wraps around inside the panel.
  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || stop !== 0) {
      return
    }
    const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>(tabbable)]
      .filter((el) => el.tabIndex >= 0 && el.getAttribute('aria-hidden') !== 'true' && el.getClientRects().length > 0)
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }

  const cycle = () => step(stop === 2 ? -2 : 1)
  const onGrabberKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      step(event.key === 'ArrowUp' ? -1 : 1)
    }
  }

  if (!drawing) {
    return null
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => { if (!next) close() }}
      modal={false}
      disablePointerDismissal
    >
      <Dialog.Portal className="relative z-(--layer-panel)">
        <div
          aria-hidden
          data-slot="settings-panel-scrim"
          className={cn(
            'fixed inset-0 bg-scrim transition-opacity duration-base ease-standard motion-reduce:transition-none',
            open && stop === 0 ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
        />
        <Dialog.Popup
          initialFocus={activeTab}
          onKeyDown={trapTab}
          data-testid={testId}
          data-stop={stop}
          className={cn(
            'fixed inset-x-0 bottom-0 mx-auto flex w-full max-w-[68rem] flex-col bg-surface-raised text-text-body outline-none',
            'border-solid border-rule border-x-0 border-t-(length:--cb-rule-row) border-b-0 md:border-x-(length:--cb-rule-row)',
            stops[stop],
            '[transition-property:top,translate,opacity] duration-base ease-standard motion-reduce:transition-none',
            'data-starting-style:translate-y-full data-ending-style:translate-y-full',
          )}
        >
          <button
            type="button"
            className={grabber}
            aria-label={t('settings-panel.height', { height: t.dynamic(`settings-panel.height.${stop}`, String(stop)) })}
            onClick={cycle}
            onKeyDown={onGrabberKey}
            data-testid="settings-panel-grabber"
          >
            <span aria-hidden className="block h-[0.25rem] w-[2.25rem] rounded-circle bg-rule transition-colors duration-fast ease-standard group-hover:bg-text-soft motion-reduce:transition-none" />
          </button>
          <div className="flex shrink-0 items-center gap-xs ps-s pe-2xs md:ps-m">
            <Dialog.Title className="m-0 min-w-0 flex-1 truncate type-title text-text">{title}</Dialog.Title>
            <span className="flex size-[2.75rem] items-center justify-center text-text-soft" data-testid="settings-sync">
              {syncError
                ? <Icon icon={WarningIcon} className="text-status-warning" aria-label={t('settings-panel.sync-error')} role="img" />
                : syncing && <Spinner label={t('settings-panel.syncing')} />}
            </span>
            <Dialog.Close className={iconButton} aria-label={t('settings-panel.close')} data-testid="settings-panel-close">
              <Icon icon={XIcon} />
            </Dialog.Close>
          </div>
          <Tabs.Root
            value={active}
            onValueChange={(value: number) => setTab(value)}
            orientation={isWide ? 'vertical' : 'horizontal'}
            className="flex min-h-0 flex-1 flex-col md:flex-row"
          >
            <Tabs.List
              aria-label={title}
              activateOnFocus
              className={cn(
                'flex shrink-0 flex-wrap gap-x-2xs px-xs pb-2xs',
                'md:w-[14rem] md:flex-col md:flex-nowrap md:gap-0 md:overflow-y-auto md:ps-s md:pe-0 md:pt-s md:pb-m',
              )}
            >
              {tabs.map((entry, index) => (
                <Fragment key={entry.id}>
                  {entry.section && (
                    <span aria-hidden className={cn('hidden px-xs pb-2xs type-label text-label md:block', index > 0 && 'md:pt-m')}>{entry.section}</span>
                  )}
                  <Tabs.Tab value={index} ref={index === active ? activeTab : undefined} className={tab} data-testid={`settings-tab-${entry.id}`}>{entry.name}</Tabs.Tab>
                </Fragment>
              ))}
            </Tabs.List>
            {tabs.map((entry, index) => (
              <Tabs.Panel
                key={entry.id}
                value={index}
                data-testid={`settings-tab-panel-${entry.id}`}
                className={cn('min-h-0 flex-1 overflow-y-auto px-s pt-s pb-xl outline-none md:px-l md:pt-s', ring, 'focus-visible:-outline-offset-2')}
              >
                <div className="max-w-[40rem]">{entry.content}</div>
              </Tabs.Panel>
            ))}
          </Tabs.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
