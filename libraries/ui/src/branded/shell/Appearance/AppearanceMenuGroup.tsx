import { Icon, CheckIcon } from '@cardinalapps/branding/icon'
import { MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator } from '@cardinalapps/branding/menu'

import { useStrings } from '../../../hooks/useStrings'

import { useAppearance, useSetAppearance } from './Appearance'
import type { Mode } from './Appearance'
import strings from './i18n'

/*
  Light or dark, and glass, in a user menu: the quick settings the legacy menu had. Choosing light
  or dark sets the `theme` setting to that built-in theme, so it replaces a custom theme.
*/
export const AppearanceMenuGroup = () => {
  const t = useStrings(strings)
  const { mode, glass } = useAppearance()
  const { setMode, setGlass } = useSetAppearance()

  return (
    <>
      <MenuSeparator />
      <MenuRadioGroup
        label={t('appearance.label')}
        value={mode}
        onValueChange={(value: Mode) => setMode(value)}
        data-testid="user-menu-appearance"
        className="py-2xs [&>[data-slot=menu-group-label]]:type-label [&>[data-slot=menu-group-label]]:text-label"
      >
        <MenuRadioItem value="light" closeOnClick={false} data-testid="appearance-light">{t('appearance.light')}</MenuRadioItem>
        <MenuRadioItem value="dark" closeOnClick={false} data-testid="appearance-dark">{t('appearance.dark')}</MenuRadioItem>
      </MenuRadioGroup>
      <MenuItem
        role="menuitemcheckbox"
        aria-checked={glass}
        closeOnClick={false}
        onClick={() => setGlass(!glass)}
        data-testid="appearance-glass"
        data-checked={glass || undefined}
      >
        <span className="min-w-0 flex-1">{t('appearance.glass')}</span>
        <Icon icon={CheckIcon} className={glass ? '' : 'invisible'} />
      </MenuItem>
    </>
  )
}
