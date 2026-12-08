import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const ENABLE_CLOUD_BACKUPS_MUSIC_SLUG = 'enable_cloud_backups_music'

export const enableCloudBackupsMusicFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: ENABLE_CLOUD_BACKUPS_MUSIC_SLUG,
  label: i18n?.['settings.enable-cloud-backups-music.label']?.[lang],
  description: i18n?.['settings.enable-cloud-backups-music.desc']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  defaultValue: false,
})
