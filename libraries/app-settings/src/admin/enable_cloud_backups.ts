import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const ENABLE_CLOUD_BACKUPS_SLUG = 'enable_cloud_backups'

export const enableCloudBackupsFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: ENABLE_CLOUD_BACKUPS_SLUG,
  label: i18n?.['settings.enable-cloud-backups.label']?.[lang],
  description: i18n?.['settings.enable-cloud-backups.desc']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  defaultValue: false,
})
