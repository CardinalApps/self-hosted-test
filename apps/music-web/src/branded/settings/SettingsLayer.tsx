import { SettingsPanel } from '@cardinalapps/ui/forms/SettingsPanel'
import type { SettingsTab } from '@cardinalapps/ui/forms/SettingsPanel'
import { useSharedSettingsTabs } from '@cardinalapps/ui/forms/SettingsTabs'
import type { GeneralSetting } from '@cardinalapps/ui/forms/SettingsTabs'
import useSettingAccess from '@cardinalapps/ui/src/components/features/SettingsPanel/useSettingAccess'
import useAudioStreamLimits from '@cardinalapps/ui/src/components/features/SettingsPanel/fields/music/useAudioStreamLimits'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'

import PlaybackTab from './PlaybackTab'
import ThemeTab from './ThemeTab'
import strings from './i18n'

const GENERAL: GeneralSetting[] = ['enable_glass', 'floating_playback_sidebar', 'open_apps_in_new_tab', 'enable_custom_context_menu', 'developer_mode']

const PLAYBACK_SLUGS = ['audio_playback_timeout', 'max_concurrent_audio_streams', 'max_concurrent_playing_audio_streams']

// While the panel shows the player limits, lowering one stops or pauses the oldest players, as the legacy fields did.
const StreamLimits = () => {
  useAudioStreamLimits()

  return null
}

/*
  Music's tabs, in the legacy panel's order so the remembered tab index means the same tab: General,
  Theme and Keyboard Shortcuts for every app, then Music Playback. Its settings belong to the whole
  install, so an account that can't change server settings doesn't get the tab.
*/
export const useSettingsTabs = (): SettingsTab[] => {
  const t = useStrings(strings)
  const canSave = useSettingAccess()
  const shared = useSharedSettingsTabs({ app: CardinalApp.MUSIC, general: GENERAL })

  return [
    shared.general,
    { id: 'theme', name: t('settings.tab.theme'), content: <ThemeTab /> },
    shared.shortcuts,
    ...(PLAYBACK_SLUGS.some(canSave)
      ? [{ id: 'music-playback', section: t('settings.section.music'), name: t('settings.tab.music-playback'), content: <PlaybackTab /> }]
      : []),
  ]
}

/*
  The settings panel. Mount it once in the signed-in app; the user menu's Settings item and the
  open-settings shortcut open it.
*/
export const SettingsLayer = () => {
  const { title } = useSharedSettingsTabs({ app: CardinalApp.MUSIC, general: GENERAL })
  const tabs = useSettingsTabs()

  return (
    <>
      {tabs.some((tab) => tab.id === 'music-playback') && <StreamLimits />}
      <SettingsPanel title={title} tabs={tabs} />
    </>
  )
}
