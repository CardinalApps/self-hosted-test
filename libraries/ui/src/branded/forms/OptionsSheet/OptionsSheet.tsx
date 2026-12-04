import { createContext, useCallback, useContext, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { Icon, XIcon } from '@cardinalapps/branding/icon'
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from '@cardinalapps/branding/sheet'

import { useStrings } from '../../../hooks/useStrings'
import { ChoiceList } from '../ChoiceList'
import type { Choice } from '../ChoiceList'

import strings from './i18n'

export type OptionsSpec = {
  // Which sheet this is, for tests: `data-sheet` (`sort`, `genre`, `history-entry`, `player`).
  id: string,
  title: string,
  options: Choice[],
  // The option in effect: checked, and where focus starts.
  selectedId?: string,
}

export type OptionsSheetProps = OptionsSpec & {
  open: boolean,
  // Picking an option closes the sheet after calling `onPick`.
  onPick: (id: string) => void,
  onClose: () => void,
  // Where the sheet is drawn, for a layer that sits over the app's header, such as the player.
  container?: HTMLElement | null,
}

/*
  The TV's options menu on the web: a sheet from the end on wider screens and from the bottom on a
  phone, with a title and the options to choose from. Esc, the scrim, the close button or a pick
  closes it, and focus goes back to what opened it.
*/
export const OptionsSheet = ({ id, open, title, options, selectedId, onPick, onClose, container }: OptionsSheetProps) => {
  const t = useStrings(strings)
  const titleId = useId()
  const initial = useRef<HTMLButtonElement>(null)

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <SheetContent container={container} initialFocus={initial} data-testid="options-sheet" data-sheet={id} className="gap-m md:max-w-[min(100vw,42.5rem)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,color-mix(in_oklab,var(--cb-color-glow)_12%,transparent),transparent_55%)]" />
        <SheetHeader className="relative items-center">
          <SheetTitle id={titleId} className="font-display type-display-m">{title}</SheetTitle>
          <SheetClose render={<Button intent="ghost" size="sm" aria-label={t('options-sheet.close')} data-testid="options-sheet-close" />}>
            <Icon icon={XIcon} />
          </SheetClose>
        </SheetHeader>
        <div className="relative">
          <ChoiceList
            choices={options}
            selectedId={selectedId}
            aria-labelledby={titleId}
            initialRef={initial}
            optionTestId="options-sheet-option"
            onPick={(option) => {
              onPick(option)
              onClose()
            }}
          />
        </div>
      </SheetContent>
    </Sheet>
  )
}

type Open = (spec: OptionsSpec, onPick: (id: string) => void) => void

const OptionsSheetContext = createContext<Open | null>(null)

/*
  One options sheet for everything below, opened with `useOptionsSheet()`, as the TV's shell hosts
  one Menu for every page.
*/
export const OptionsSheetProvider = ({ children }: { children?: ReactNode }) => {
  const [current, setCurrent] = useState<{ spec: OptionsSpec, onPick: (id: string) => void, key: number } | null>(null)
  const [open, setOpen] = useState(false)

  const show = useCallback<Open>((spec, onPick) => {
    setCurrent((was) => ({ spec, onPick, key: (was?.key ?? 0) + 1 }))
    setOpen(true)
  }, [])

  return (
    <OptionsSheetContext.Provider value={show}>
      {children}
      {current && (
        <OptionsSheet
          key={current.key}
          open={open}
          {...current.spec}
          onPick={current.onPick}
          onClose={() => setOpen(false)}
        />
      )}
    </OptionsSheetContext.Provider>
  )
}

// `open(spec, onPick)`: shows the shell's options sheet; `onPick` gets the chosen option's id.
export const useOptionsSheet = (): Open => {
  const open = useContext(OptionsSheetContext)

  return useMemo(() => open ?? (() => {
    throw new Error('useOptionsSheet needs an OptionsSheetProvider above it')
  }), [open])
}
