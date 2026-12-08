import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { KeyboardEvent, ReactNode, RefObject, SyntheticEvent } from 'react'
import { Popover } from '@base-ui/react/popover'
import { Button } from '@cardinalapps/branding/button'
import { Icon, CaretLeftIcon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import { ChoiceList } from '../ChoiceList'
import type { Choice } from '../ChoiceList'

import strings from './i18n'

export type OptionsSpec = {
  // Which popout this is, for tests: `data-sheet` (`sort`, `genre`, `history`, `player`).
  id: string,
  title: string,
  options: Choice[],
  // The option in effect: checked, and where focus starts.
  selectedId?: string,
}

// A question with two answers. Focus starts on `cancel`; `destructive` draws `confirm` as a danger button.
export type ConfirmSpec = {
  id: string,
  kind: 'confirm',
  title: string,
  message?: string,
  cancel: { id: string, label: string },
  confirm: { id: string, label: string },
  destructive?: boolean,
}

export type PopoutSpec = OptionsSpec | ConfirmSpec

// What a popout is anchored to: the control that opened it, or the event of pressing it.
export type Anchor = Element | SyntheticEvent | null | undefined

export type OptionsSheetProps = PopoutSpec & {
  open: boolean,
  // The popout closes after a pick, unless `onPick` returns true because it showed something else in place.
  onPick: (id: string) => boolean | void,
  onClose: () => void,
  // A back button, and the back arrow key: for a choice opened in place from another.
  onBack?: () => void,
  anchor?: Anchor,
  // Where the popout is drawn, for a layer that sits over the app's header, such as the player.
  container?: HTMLElement | null,
}

const PHONE = '(width < 48rem)'

const subscribePhone = (change: () => void) => {
  const query = typeof window !== 'undefined' ? window.matchMedia?.(PHONE) : undefined
  query?.addEventListener('change', change)

  return () => query?.removeEventListener('change', change)
}

const isPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE).matches

export const anchorOf = (anchor: Anchor): Element | null => {
  if (!anchor) {
    return null
  }

  if (anchor instanceof Element) {
    return anchor
  }

  return anchor.currentTarget instanceof Element ? anchor.currentTarget : null
}

const spaceS = () => {
  if (typeof document === 'undefined') {
    return 0
  }

  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cb-space-s')) || 0
}

/*
  The TV's options menu on the web: a popout under the control that opened it, with a title and the
  options to choose from, or a two-button question. On a phone the same popout rises from the
  bottom edge at full width, where a thumb reaches it and a long list has room. Tab stays inside
  it; Esc, a press outside or a pick closes it, and focus goes back to the control. It rests on
  the brand's resting depth: none in Haus, a soft shadow in Theater.
*/
export const OptionsSheet = ({ open, onPick, onClose, onBack, anchor, container, ...spec }: OptionsSheetProps) => {
  const t = useStrings(strings)
  const phone = useSyncExternalStore(subscribePhone, isPhone, () => false)
  const initial = useRef<HTMLButtonElement>(null)
  const shown = useRef(spec.id)
  const element = anchorOf(anchor)
  const edge = phone || !element
  const [gap] = useState(spaceS)
  const returnTo = useMemo(() => ({ current: element instanceof HTMLElement ? element : null }), [element])

  const bottomEdge = useMemo(() => ({
    getBoundingClientRect: () => DOMRect.fromRect({ x: gap, y: window.innerHeight, width: window.innerWidth - 2 * gap, height: 0 }),
  }), [gap])

  // Something else shown in place takes focus as the first did.
  useEffect(() => {
    if (open && shown.current !== spec.id) {
      shown.current = spec.id
      initial.current?.focus()
    }
  }, [open, spec.id])

  const pick = (id: string) => {
    if (!onPick(id)) {
      onClose()
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const back = getComputedStyle(event.currentTarget).direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft'

    if (onBack && event.key === back) {
      event.preventDefault()
      onBack()
    }
  }

  return (
    <Popover.Root
      open={open}
      modal="trap-focus"
      onOpenChange={(next, details) => {
        if (next) {
          return
        }

        // Pressing the control that opened it is the control's to answer: it closes it, or opens another.
        const event = details.event as Event & { relatedTarget?: EventTarget | null }
        const target = details.reason === 'focus-out' ? event?.relatedTarget : event?.target
        if ((details.reason === 'outside-press' || details.reason === 'focus-out') && element && target instanceof Node && element.contains(target)) {
          details.cancel()
          return
        }

        onClose()
      }}
    >
      <Popover.Portal container={container}>
        {/* Haus has no depth to lift a phone's sheet off the page, so the page dims behind it. */}
        {phone && (
          <Popover.Backdrop
            data-testid="options-sheet-scrim"
            className="fixed inset-0 hidden bg-scrim transition-opacity duration-fast ease-standard haus:block starting:opacity-0 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none"
          />
        )}
        <Popover.Positioner
          anchor={edge ? bottomEdge : element}
          side={edge ? 'top' : 'bottom'}
          align={edge ? 'center' : 'start'}
          sideOffset={gap}
          collisionPadding={gap}
          className="z-(--layer-popup,20) outline-none"
        >
          <Popover.Popup
            initialFocus={initial}
            finalFocus={returnTo.current ? returnTo : true}
            onKeyDown={onKeyDown}
            data-testid="options-sheet"
            data-sheet={spec.id}
            data-slot="options-popout"
            data-phone={phone ? '' : undefined}
            className={[
              'flex flex-col overflow-hidden rounded-card border-solid border-(length:--cb-rule-row) border-rule bg-surface-raised text-text [box-shadow:var(--cb-depth-rest-m)] outline-none',
              'max-h-[min(34rem,var(--available-height))] origin-(--transform-origin) transition-[opacity,scale] duration-fast ease-standard',
              // Mounted already open, the popup gets no starting style from base-ui; the CSS one covers it.
              'starting:scale-96 starting:opacity-0 data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0',
              edge ? 'w-(--anchor-width)' : 'w-max min-w-[max(var(--anchor-width),16rem)] max-w-[min(26rem,var(--available-width))]',
            ].join(' ')}
          >
            {'kind' in spec && spec.kind === 'confirm'
              ? (
                <div className="flex flex-col gap-2xs p-s">
                  <Popover.Title className="m-0 type-body font-semibold text-text">{spec.title}</Popover.Title>
                  {spec.message && <Popover.Description className="m-0 type-body-s text-text-soft">{spec.message}</Popover.Description>}
                  <div className="flex justify-end gap-xs pt-xs">
                    <Button ref={initial} intent="ghost" size="sm" onClick={() => pick(spec.cancel.id)} data-testid="options-sheet-option" data-option={spec.cancel.id}>
                      {spec.cancel.label}
                    </Button>
                    <Button intent={spec.destructive ? 'danger' : 'primary'} size="sm" onClick={() => pick(spec.confirm.id)} data-testid="options-sheet-option" data-option={spec.confirm.id}>
                      {spec.confirm.label}
                    </Button>
                  </div>
                </div>
              )
              : (
                <OptionsBody spec={spec as OptionsSpec} initial={initial} onBack={onBack} backLabel={t('options-sheet.back')} onPick={pick} />
              )}
            <Popover.Close tabIndex={-1} className="sr-only" data-testid="options-sheet-close">{t('options-sheet.close')}</Popover.Close>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

type OptionsBodyProps = {
  spec: OptionsSpec,
  initial: RefObject<HTMLButtonElement | null>,
  onBack?: () => void,
  backLabel: string,
  onPick: (id: string) => void,
}

const OptionsBody = ({ spec, initial, onBack, backLabel, onPick }: OptionsBodyProps) => {
  const titleId = useId()

  return (
    <>
      <div className="flex min-h-[2.75rem] shrink-0 items-center gap-2xs px-s pt-2xs">
        {onBack && (
          <Button intent="ghost" size="sm" aria-label={backLabel} onClick={onBack} data-testid="options-sheet-back" className="-ms-xs">
            <Icon icon={CaretLeftIcon} className="rtl:-scale-x-100" />
          </Button>
        )}
        <Popover.Title id={titleId} className="m-0 min-w-0 truncate type-body-s font-semibold text-text-soft">{spec.title}</Popover.Title>
      </div>
      <div className="min-h-0 overflow-y-auto p-2xs pt-0">
        <ChoiceList
          compact
          choices={spec.options}
          selectedId={spec.selectedId}
          aria-labelledby={titleId}
          initialRef={initial}
          optionTestId="options-sheet-option"
          onPick={onPick}
        />
      </div>
    </>
  )
}

// A pick's answer that shows another choice in place of this one, with a way back.
export type OptionsStep = { spec: PopoutSpec, onPick: OnPick }

export type OnPick = (id: string) => OptionsStep | void

type Open = (spec: PopoutSpec, onPick: OnPick, anchor: Anchor) => void

const OptionsSheetContext = createContext<Open | null>(null)

const focused = () => (document.activeElement && document.activeElement !== document.body ? document.activeElement : null)

type Current = { steps: OptionsStep[], anchor: Element | null, key: number }

/*
  One options popout for everything below, opened with `useOptionsSheet()`, as the TV's shell hosts
  one Menu for every page.
*/
export const OptionsSheetProvider = ({ children }: { children?: ReactNode }) => {
  const [current, setCurrent] = useState<Current | null>(null)
  const [open, setOpen] = useState(false)
  const live = useRef({ open, anchor: null as Element | null })

  useEffect(() => {
    live.current = { open, anchor: current?.anchor ?? null }
  }, [open, current])

  const show = useCallback<Open>((spec, onPick, anchor) => {
    const element = anchorOf(anchor)

    // Its own control pressed again closes it.
    if (live.current.open && element && element === live.current.anchor) {
      setOpen(false)
      return
    }

    setCurrent((was) => ({ steps: [{ spec, onPick }], anchor: element ?? focused(), key: (was?.key ?? 0) + 1 }))
    setOpen(true)
  }, [])

  const step = current?.steps.at(-1)

  return (
    <OptionsSheetContext.Provider value={show}>
      {children}
      {current && step && (
        <OptionsSheet
          key={current.key}
          open={open}
          {...step.spec}
          anchor={current.anchor}
          onBack={current.steps.length > 1 ? () => setCurrent((was) => was && { ...was, steps: was.steps.slice(0, -1) }) : undefined}
          onPick={(id) => {
            const next = step.onPick(id)
            if (next) {
              setCurrent((was) => was && { ...was, steps: [...was.steps, next] })
              return true
            }
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </OptionsSheetContext.Provider>
  )
}

// `open(spec, onPick, anchor)`: shows the shell's options popout by `anchor`; `onPick` gets the chosen option's id.
export const useOptionsSheet = (): Open => {
  const open = useContext(OptionsSheetContext)

  return useMemo(() => open ?? (() => {
    throw new Error('useOptionsSheet needs an OptionsSheetProvider above it')
  }), [open])
}
