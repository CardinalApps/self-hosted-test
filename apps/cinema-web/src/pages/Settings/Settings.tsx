import { SettingsPage } from '@cardinalapps/ui/forms/SettingsPage'
import { useSharedSettingsTabs } from '@cardinalapps/ui/forms/SettingsTabs'
import type { GeneralSetting } from '@cardinalapps/ui/forms/SettingsTabs'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'

import NotFound from '../NotFound'

/*
  Of the account-wide settings, the ones Cinema acts on: the user menu's links to the other apps
  and the developer tools. Cinema wears the Theater brand with no choice of look, so it has no
  appearance settings and no Theme tab; it has no right-click menu or playback sidebar, and with
  one player at a time (W56) no Cinema tab either.
*/
const GENERAL: GeneralSetting[] = ['open_apps_in_new_tab', 'developer_mode']

const Settings = () => {
  const { title, general, shortcuts } = useSharedSettingsTabs({ app: CardinalApp.CINEMA, general: GENERAL })

  return <SettingsPage title={title} tabs={[general, shortcuts]} notFound={<NotFound />} />
}

export default Settings
