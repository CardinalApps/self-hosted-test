import type { SettingsTab } from '@cardinalapps/ui/forms/SettingsPage'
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

const useCanSavePlayback = () => PLAYBACK_SLUGS.some(useSettingAccess())

/*
  Music's settings: General, Theme and Keyboard Shortcuts for every app, then Music Playback. Its
  settings belong to the whole install, so an account that can't change server settings doesn't
  get the tab.
*/
export const useSettingsTabs = () => {
  const t = useStrings(strings)
  const canSavePlayback = useCanSavePlayback()
  const { title, general, shortcuts } = useSharedSettingsTabs({ app: CardinalApp.MUSIC, general: GENERAL })
  const tabs: SettingsTab[] = [
    general,
    { id: 'theme', name: t('settings.tab.theme'), content: <ThemeTab /> },
    shortcuts,
    ...(canSavePlayback
      ? [{ id: 'music-playback', section: t('settings.section.music'), name: t('settings.tab.music-playback'), content: <PlaybackTab /> }]
      : []),
  ]

  return { title, tabs }
}

const Enforce = () => {
  useAudioStreamLimits()

  return null
}

/*
  Lowering a player limit stops or pauses the oldest players, as the legacy fields did. It runs for
  the whole signed-in app, not only on the settings page, so a limit that arrives from the server
  is held to as well. Only an account that may change the limits enforces them.
*/
export const StreamLimits = () => (useCanSavePlayback() ? <Enforce /> : null)
