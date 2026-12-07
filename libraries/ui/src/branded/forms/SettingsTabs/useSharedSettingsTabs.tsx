import { useStrings } from '../../../hooks/useStrings'
import type { CardinalApp } from '../../../lib/env/cardinal'
import type { SettingsTab } from '../SettingsPage'

import { GeneralTab } from './GeneralTab'
import type { GeneralSetting } from './GeneralTab'
import strings from './i18n'
import { ShortcutsTab } from './ShortcutsTab'

/**
 * The settings page's title and the tabs every app's settings page has, for the app to place among its own
 * (`[general, theme, shortcuts, ...]`). General shows only the settings named for this app.
 */
export const useSharedSettingsTabs = ({ app, general }: { app: CardinalApp, general: readonly GeneralSetting[] }) => {
  const t = useStrings(strings)

  return {
    title: t('settings.title'),
    general: {
      id: 'general',
      section: t('settings.section.global'),
      name: t('settings.tab.general'),
      content: <GeneralTab app={app} settings={general} />,
    } satisfies SettingsTab,
    shortcuts: {
      id: 'keyboard-shortcuts',
      name: t('settings.tab.shortcuts'),
      content: <ShortcutsTab app={app} />,
    } satisfies SettingsTab,
  }
}
