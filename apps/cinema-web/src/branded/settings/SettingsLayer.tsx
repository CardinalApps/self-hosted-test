import { SettingsPanel } from '@cardinalapps/ui/forms/SettingsPanel'
import { useSharedSettingsTabs } from '@cardinalapps/ui/forms/SettingsTabs'
import type { GeneralSetting } from '@cardinalapps/ui/forms/SettingsTabs'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'

/*
  Of the account-wide settings, the ones Cinema acts on: the user menu's links to the other apps
  and the developer tools. Cinema wears the Theater brand with no choice of look, so it has no
  appearance settings and no Theme tab; it has no right-click menu or playback sidebar, and with
  one player at a time (W56) no Cinema tab either.
*/
const GENERAL: GeneralSetting[] = ['open_apps_in_new_tab', 'developer_mode']

/*
  The settings panel. Mount it once in the signed-in app; the user menu's Settings item and the
  open-settings shortcut open it.
*/
export const SettingsLayer = () => {
  const { title, general, shortcuts } = useSharedSettingsTabs({ app: CardinalApp.CINEMA, general: GENERAL })

  return <SettingsPanel title={title} tabs={[general, shortcuts]} />
}
