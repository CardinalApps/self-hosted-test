import { Icon, GearSixIcon } from '@cardinalapps/branding/icon'
import { MenuItem } from '@cardinalapps/branding/menu'

import { useStrings } from '../../../hooks/useStrings'
import { useOpenSettings } from '../SettingsPage'

import strings from './i18n'

// The user menu's Settings item, for its `actions`: it goes to the app's settings page.
export const SettingsMenuItem = () => {
  const t = useStrings(strings)
  const openSettings = useOpenSettings()

  return (
    <MenuItem data-testid="user-menu-settings" onClick={openSettings}>
      <Icon icon={GearSixIcon} />
      {t('settings.title')}
    </MenuItem>
  )
}
