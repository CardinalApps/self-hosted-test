import { NumberField } from '@cardinalapps/ui/forms/NumberField'
import { SettingRow, SettingsSection } from '@cardinalapps/ui/forms/SettingRow'
import { useSetting } from '@cardinalapps/ui/forms/SettingsTabs'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'

import strings from './i18n'

// How the music player behaves on this server: settings for the whole install, which only an admin sees.
const PlaybackTab = () => {
  const t = useStrings(strings)
  const [timeout, setPlaybackTimeout] = useSetting<number>('audio_playback_timeout', CardinalApp.MUSIC)
  const [maxPlayers, setMaxPlayers] = useSetting<number>('max_concurrent_audio_streams', CardinalApp.MUSIC)
  const [maxPlaying, setMaxPlaying] = useSetting<number>('max_concurrent_playing_audio_streams', CardinalApp.MUSIC)
  const players = Number(maxPlayers) || 1

  return (
    <>
      <SettingsSection label={t('settings.playback.player')}>
        <SettingRow label={t('settings.playback.timeout')} help={t('settings.playback.timeout.help')}>
          {({ labelId, helpId }) => (
            <NumberField
              value={Number(timeout) || 8000}
              min={250}
              max={30000}
              step={250}
              unit={t('settings.playback.timeout.unit')}
              onCommit={setPlaybackTimeout}
              aria-labelledby={labelId}
              aria-describedby={helpId}
              data-testid="setting-audio_playback_timeout"
            />
          )}
        </SettingRow>
      </SettingsSection>
      <SettingsSection label={t('settings.playback.multi-player')}>
        <SettingRow label={t('settings.playback.max-players')} help={t('settings.playback.max-players.help')}>
          {({ labelId, helpId }) => (
            <NumberField
              value={players}
              min={1}
              max={10}
              onCommit={setMaxPlayers}
              aria-labelledby={labelId}
              aria-describedby={helpId}
              data-testid="setting-max_concurrent_audio_streams"
            />
          )}
        </SettingRow>
        <SettingRow label={t('settings.playback.max-playing')}>
          {({ labelId }) => (
            <NumberField
              value={Number(maxPlaying) || 1}
              min={1}
              max={players}
              onCommit={setMaxPlaying}
              aria-labelledby={labelId}
              data-testid="setting-max_concurrent_playing_audio_streams"
            />
          )}
        </SettingRow>
      </SettingsSection>
    </>
  )
}

export default PlaybackTab
