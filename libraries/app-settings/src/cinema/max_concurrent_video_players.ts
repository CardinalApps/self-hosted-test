import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const MAX_CONCURRENT_VIDEO_PLAYERS = 'max_concurrent_video_players'

export const maxConcurrentVideoPlayersFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: MAX_CONCURRENT_VIDEO_PLAYERS,
  label: i18n?.['settings.max-concurrent-video-players.label']?.[lang],
  description: i18n?.['settings.max-concurrent-video-players.desc']?.[lang],
  type: 'number',
  storage: 'media_server',
  defaultValue: 1,
})
