import { Icon, CheckIcon, GearSixIcon } from '@cardinalapps/branding/icon'
import { MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator } from '@cardinalapps/branding/menu'

import useThemeOptions from '../../../components/features/SettingsPanel/ThemeEditor/useThemeOptions'
import { useStrings } from '../../../hooks/useStrings'

import { useHasSettingsPanel, useOpenSettingsPanel } from '../../forms/SettingsPanel'
import { useAppearance, useSetAppearance } from './Appearance'
import strings from './i18n'

/*
  The quick settings the legacy user menu had: the theme (light, dark or one of the account's
  custom themes) and glass, then Settings, which opens the panel with everything else. The theme
  here is the same `theme` setting the panel's Theme tab chooses.
*/
export const AppearanceMenuGroup = () => {
  const t = useStrings(strings)
  const { theme, mode, glass } = useAppearance()
  const { setTheme, setGlass } = useSetAppearance()
  const options = useThemeOptions()
  const hasPanel = useHasSettingsPanel()
  const openPanel = useOpenSettingsPanel()
  const value = theme in options ? theme : mode
  const label = (key: string, name: string) => (key === 'light' || key === 'dark' ? t(`appearance.${key}`) : name)

  return (
    <>
      <MenuSeparator />
      <MenuRadioGroup
        label={t('appearance.label')}
        value={value}
        onValueChange={(next: string) => setTheme(next)}
        data-testid="user-menu-appearance"
        className="py-2xs [&>[data-slot=menu-group-label]]:type-label [&>[data-slot=menu-group-label]]:text-label"
      >
        {Object.entries(options).map(([key, name]) => (
          <MenuRadioItem key={key} value={key} closeOnClick={false} data-testid={`appearance-${key.replace(':', '-')}`}>
            {label(key, name)}
          </MenuRadioItem>
        ))}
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
      {hasPanel && (
        <MenuItem data-testid="user-menu-settings" onClick={openPanel}>
          <Icon icon={GearSixIcon} />
          {t('appearance.settings')}
        </MenuItem>
      )}
    </>
  )
}
