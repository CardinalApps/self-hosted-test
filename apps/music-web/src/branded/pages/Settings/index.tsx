import { SettingsPage } from '@cardinalapps/ui/forms/SettingsPage'

import { useSettingsTabs } from '../../settings'
import NotFound from '../../shell/NotFound'

const Settings = () => {
  const { title, tabs } = useSettingsTabs()

  return <SettingsPage title={title} tabs={tabs} notFound={<NotFound />} className="pt-m" />
}

export default Settings
