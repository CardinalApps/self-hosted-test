import { Switch } from '@cardinalapps/ui/forms/Switch'
import { SettingsSection } from '@cardinalapps/ui/forms/SettingRow'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from './i18n'
import { useSetting } from './useSetting'

/*
  The settings that apply in every Cardinal app the account opens: each is stored for the account
  on the Media Server, not for this app.
*/
const GeneralTab = () => {
  const t = useStrings(strings)
  const [glass, setGlass] = useSetting<boolean>('enable_glass')
  const [floating, setFloating] = useSetting<boolean>('floating_playback_sidebar')
  const [newTab, setNewTab] = useSetting<boolean>('open_apps_in_new_tab')
  const [contextMenu, setContextMenu] = useSetting<boolean>('enable_custom_context_menu')
  const [developer, setDeveloper] = useSetting<boolean>('developer_mode')

  return (
    <>
      <SettingsSection label={t('settings.general.appearance')}>
        <Switch label={t('settings.general.glass')} help={t('settings.general.glass.help')} checked={!!glass} onCheckedChange={setGlass} data-testid="setting-enable_glass" />
        <Switch label={t('settings.general.floating-sidebar')} help={t('settings.general.floating-sidebar.help')} checked={!!floating} onCheckedChange={setFloating} data-testid="setting-floating_playback_sidebar" />
      </SettingsSection>
      <SettingsSection label={t('settings.general.behavior')}>
        <Switch label={t('settings.general.new-tab')} checked={!!newTab} onCheckedChange={setNewTab} data-testid="setting-open_apps_in_new_tab" />
        <Switch label={t('settings.general.context-menu')} help={t('settings.general.context-menu.help')} checked={!!contextMenu} onCheckedChange={setContextMenu} data-testid="setting-enable_custom_context_menu" />
        <Switch label={t('settings.general.developer-mode')} checked={!!developer} onCheckedChange={setDeveloper} data-testid="setting-developer_mode" />
      </SettingsSection>
    </>
  )
}

export default GeneralTab
