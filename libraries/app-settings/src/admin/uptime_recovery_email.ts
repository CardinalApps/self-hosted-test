import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const UPTIME_RECOVERY_EMAIL_SLUG = 'uptime_recovery_email'

export const uptimeRecoveryEmailFactory: SettingsFieldFactory = (_app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: UPTIME_RECOVERY_EMAIL_SLUG,
  label: i18n?.['settings.uptime-recovery-email.label']?.[lang],
  description: i18n?.['settings.uptime-recovery-email.desc']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  defaultValue: true,
})
