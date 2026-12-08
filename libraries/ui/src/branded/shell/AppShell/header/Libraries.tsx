import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { Icon, CaretDownIcon, CheckIcon } from '@cardinalapps/branding/icon'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@cardinalapps/branding/menu'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useStrings } from '../../../../hooks/useStrings'
import { useGetLibrariesQuery } from '../../../../store/apis/libraries'
import { appSelectors } from '../../../../store/slices/app'
import { libraryActions, librarySelectors } from '../../../../store/slices/library'

import { StackIcon } from '../../Glyphs'
import { focusRing } from '../../Layout'
import strings from './i18n'
import { librariesFor, libraryScope, switcherShown } from './scope'

const ALL_LIBRARIES = { take: 9999, skip: 0, order: 'ASC' } as const

/*
  The app's own libraries on the server and the ones it is showing. None chosen means all of them; changing it refetches every library-scoped list. A
  chosen library the server no longer lists is let go of, so the app is never left narrowed to
  nothing with no way back.
*/
export const useLibrarySelection = () => {
  const dispatch = useAppDispatch()
  const chosen = useSelector(librarySelectors.current)
  const app = useSelector(appSelectors.app)
  const { data, isSuccess, isError } = useGetLibrariesQuery(ALL_LIBRARIES)
  const options = Array.isArray(data) ? librariesFor(app, data).map((library) => ({ label: library.name, value: library.libraryId })) : []
  const known = isSuccess ? options.map((option) => option.value) : isError ? null : undefined
  const scope = libraryScope(chosen, known)
  const value = scope ?? chosen
  const stale = Array.isArray(known) && scope !== undefined && scope.length !== chosen.length

  useEffect(() => {
    if (stale) {
      dispatch(libraryActions.set(scope))
    }
  }, [stale])

  return {
    options,
    // The server answered and this account sees no libraries: there is nothing to switch between.
    empty: isSuccess && options.length === 0,
    value,
    // What a library-scoped list sends as `libraries`; undefined until a choice can be checked.
    scope,
    set: (next: string[]) => dispatch(libraryActions.set(next)),
    toggle: (id: string) => dispatch(libraryActions.set(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])),
  }
}

/*
  The `libraries` argument for a library-scoped list, and whether to hold the request until the
  stored choice has been checked against the server's libraries.
*/
export const useLibraryScope = () => {
  const { scope } = useLibrarySelection()

  return { libraries: scope ?? [], pending: scope === undefined, key: (scope ?? []).join(',') }
}

/*
  The header's library switcher: what it's showing in a word ("All libraries", a library's name,
  "2 libraries"), a menu of the libraries to tick. On a phone only its glyph shows, with a dot while
  it narrows. An account that sees no libraries has nothing to switch, so it isn't shown.
*/
// `className` goes on the trigger, for a header whose controls are shaped differently.
export const LibraryMenu = ({ className = '' }: { className?: string }) => {
  const t = useStrings(strings)
  const { options, value, toggle, set } = useLibrarySelection()
  const chosen = options.filter((option) => value.includes(option.value))
  const summary = chosen.length === 0 ? t('header.libraries.all')
    : chosen.length === 1 ? chosen[0].label
      : t('header.libraries.some', { count: chosen.length })

  if (!switcherShown(options.length)) {
    return null
  }

  return (
    <Menu>
      <MenuTrigger
        data-testid="header-libraries"
        data-scoped={value.length ? '' : undefined}
        aria-label={`${t('header.libraries')}: ${summary}`}
        className={`relative flex h-[2.75rem] min-w-[2.75rem] max-w-[14rem] shrink cursor-pointer items-center justify-center gap-2xs border-0 bg-transparent px-xs type-body-s text-text-body transition-colors duration-fast ease-standard hover:bg-surface-hover data-popup-open:bg-surface-hover data-popup-open:text-text motion-reduce:transition-none ${focusRing} ${className}`}
      >
        <Icon icon={StackIcon} className="shrink-0 text-(length:--cb-type-title-font-size) md:text-[1.25em]" />
        <span className="truncate max-md:sr-only">{summary}</span>
        {value.length > 0 && <span aria-hidden="true" className="absolute end-2xs top-2xs size-[0.5rem] rounded-[calc(infinity*1px)] bg-primary md:hidden" />}
        <Icon icon={CaretDownIcon} className="shrink-0 text-text-soft max-md:hidden" />
      </MenuTrigger>
      <MenuContent align="end" data-testid="header-libraries-menu" className="w-[min(calc(100vw-2*var(--cb-space-s)),16rem)] [&_[data-slot=menu-item][data-highlighted]]:bg-surface-hover [&_[data-slot=menu-item][data-highlighted]]:text-text [&_[data-slot=menu-radio-item][data-highlighted]]:bg-surface-hover [&_[data-slot=menu-radio-item][data-highlighted]]:text-text transition-[opacity,translate] data-starting-style:-translate-y-2xs data-ending-style:-translate-y-2xs motion-reduce:transition-none [&_[data-slot=menu-item]]:py-2xs [&_[data-slot=menu-item]]:type-body-s">
        {options.length > 0 && (
          <MenuItem
            role="menuitemcheckbox"
            aria-checked={value.length === 0}
            closeOnClick={false}
            onClick={() => set([])}
            data-testid="header-libraries-all"
          >
            <span className="min-w-0 flex-1">{t('header.libraries.all')}</span>
            <Icon icon={CheckIcon} className={value.length === 0 ? '' : 'invisible'} />
          </MenuItem>
        )}
        {options.map((option) => {
          const on = value.includes(option.value)

          return (
            <MenuItem
              key={option.value}
              role="menuitemcheckbox"
              aria-checked={on}
              closeOnClick={false}
              onClick={() => toggle(option.value)}
              data-testid="header-library"
              data-library={option.value}
            >
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              <Icon icon={CheckIcon} className={on ? '' : 'invisible'} />
            </MenuItem>
          )
        })}
      </MenuContent>
    </Menu>
  )
}
