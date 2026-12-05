import { SettingsPanel } from '@cardinalapps/ui/forms/SettingsPanel'
import type { SettingsTab } from '@cardinalapps/ui/forms/SettingsPanel'
import useSettingAccess from '@cardinalapps/ui/src/components/features/SettingsPanel/useSettingAccess'
import useAudioStreamLimits from '@cardinalapps/ui/src/components/features/SettingsPanel/fields/music/useAudioStreamLimits'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import GeneralTab from './GeneralTab'
import PlaybackTab from './PlaybackTab'
import ShortcutsTab from './ShortcutsTab'
import ThemeTab from './ThemeTab'
import strings from './i18n'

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

  return [
    { id: 'general', section: t('settings.section.global'), name: t('settings.tab.general'), content: <GeneralTab /> },
    { id: 'theme', name: t('settings.tab.theme'), content: <ThemeTab /> },
    { id: 'keyboard-shortcuts', name: t('settings.tab.shortcuts'), content: <ShortcutsTab /> },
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
  const t = useStrings(strings)
  const tabs = useSettingsTabs()

  return (
    <>
      {tabs.some((tab) => tab.id === 'music-playback') && <StreamLimits />}
      <SettingsPanel title={t('settings.title')} tabs={tabs} />
    </>
  )
}
