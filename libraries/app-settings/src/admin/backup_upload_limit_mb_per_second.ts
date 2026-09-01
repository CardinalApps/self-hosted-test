import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const BACKUP_UPLOAD_LIMIT_MB_PER_SECOND_SLUG = 'backup_upload_limit_mb_per_second'

// The slowest and fastest the admin app will offer. The limit is a courtesy to the rest of the
// household's connection, not a throughput target, so the ceiling is generous rather than exact.
export const BACKUP_UPLOAD_LIMIT_MIN = 1
export const BACKUP_UPLOAD_LIMIT_MAX = 1000

export const BACKUP_UPLOAD_LIMIT_DEFAULT = 5

export const backupUploadLimitFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: BACKUP_UPLOAD_LIMIT_MB_PER_SECOND_SLUG,
  label: i18n?.['settings.backup-upload-limit.label']?.[lang],
  description: i18n?.['settings.backup-upload-limit.desc']?.[lang],
  type: 'number',
  storage: 'media_server',
  defaultValue: BACKUP_UPLOAD_LIMIT_DEFAULT,
})
