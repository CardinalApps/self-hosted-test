import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const ENABLE_BACKUP_UPLOAD_LIMIT_SLUG = 'enable_backup_upload_limit'

export const enableBackupUploadLimitFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: ENABLE_BACKUP_UPLOAD_LIMIT_SLUG,
  label: i18n?.['settings.enable-backup-upload-limit.label']?.[lang],
  description: i18n?.['settings.enable-backup-upload-limit.desc']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  defaultValue: true,
})
