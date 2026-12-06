import { Icon, GearSixIcon } from '@cardinalapps/branding/icon'
import { MenuItem } from '@cardinalapps/branding/menu'

import { useStrings } from '../../../hooks/useStrings'
import { useOpenSettingsPanel } from '../SettingsPanel'

import strings from './i18n'

// The user menu's Settings item, for its `actions`: it opens the panel the app mounted.
export const SettingsMenuItem = () => {
  const t = useStrings(strings)
  const openSettings = useOpenSettingsPanel()

  return (
    <MenuItem data-testid="user-menu-settings" onClick={openSettings}>
      <Icon icon={GearSixIcon} />
      {t('settings.title')}
    </MenuItem>
  )
}
