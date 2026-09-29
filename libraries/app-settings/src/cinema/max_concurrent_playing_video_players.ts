import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const MAX_CONCURRENT_PLAYING_VIDEO_PLAYERS = 'max_concurrent_playing_video_players'

export const maxConcurrentPlayingVideoPlayersFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: MAX_CONCURRENT_PLAYING_VIDEO_PLAYERS,
  label: i18n?.['settings.max-concurrent-playing-video-players.label']?.[lang],
  description: i18n?.['settings.max-concurrent-playing-video-players.desc']?.[lang],
  type: 'number',
  storage: 'media_server',
  defaultValue: 1,
})
