import { useSelector } from 'react-redux'
import { Icon, CaretDownIcon, CheckIcon } from '@cardinalapps/branding/icon'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@cardinalapps/branding/menu'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useStrings } from '../../../../hooks/useStrings'
import { useGetLibrariesQuery } from '../../../../store/apis/libraries'
import { libraryActions, librarySelectors } from '../../../../store/slices/library'

import { StackIcon } from '../../Glyphs'
import { focusRing } from '../../Layout'
import strings from './i18n'

/*
  The libraries the server has and the ones the app is showing, as the legacy library switcher read
  and set them. None chosen means all of them; changing it refetches every library-scoped list.
*/
export const useLibrarySelection = () => {
  const dispatch = useAppDispatch()
  const value = useSelector(librarySelectors.current)
  const { data, isSuccess } = useGetLibrariesQuery({ take: 9999, skip: 0, order: 'ASC' })
  const options = Array.isArray(data) ? data.map((library) => ({ label: library.name, value: library.libraryId })) : []

  return {
    options,
    // The server answered and this account sees no libraries: there is nothing to switch between.
    empty: isSuccess && options.length === 0,
    value,
    set: (next: string[]) => dispatch(libraryActions.set(next)),
    toggle: (id: string) => dispatch(libraryActions.set(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])),
  }
}

/*
  The header's library switcher: what it's showing in a word ("All libraries", a library's name,
  "2 libraries"), a menu of the libraries to tick. On a phone only its glyph shows. An account that
  sees no libraries has nothing to switch, so it isn't shown.
*/
export const LibraryMenu = () => {
  const t = useStrings(strings)
  const { options, value, toggle, set, empty } = useLibrarySelection()
  const chosen = options.filter((option) => value.includes(option.value))
  const summary = chosen.length === 0 ? t('header.libraries.all')
    : chosen.length === 1 ? chosen[0].label
      : t('header.libraries.some', { count: chosen.length })

  if (empty) {
    return null
  }

  return (
    <Menu>
      <MenuTrigger
        data-testid="header-libraries"
        aria-label={`${t('header.libraries')}: ${summary}`}
        className={`flex h-[2.75rem] min-w-[2.75rem] max-w-[14rem] shrink cursor-pointer items-center justify-center gap-2xs border-0 bg-transparent px-xs type-body-s text-text-body transition-colors duration-fast ease-standard hover:bg-surface-hover data-popup-open:bg-surface-hover data-popup-open:text-text motion-reduce:transition-none ${focusRing}`}
      >
        <Icon icon={StackIcon} className="shrink-0 text-(length:--cb-type-title-font-size) md:text-[1.25em]" />
        <span className="truncate max-md:sr-only">{summary}</span>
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
