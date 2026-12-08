import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG = 'enable_cloud_backups_photos'

export const enableCloudBackupsPhotosFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG,
  label: i18n?.['settings.enable-cloud-backups-photos.label']?.[lang],
  description: i18n?.['settings.enable-cloud-backups-photos.desc']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  defaultValue: false,
})
