import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'
import { UPTIME_INTERVAL_OPTIONS } from './uptime_ping_interval'

export const UPTIME_GRACE_PERIOD_SLUG = 'uptime_grace_period'

export const uptimeGracePeriodFactory: SettingsFieldFactory = (_app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: UPTIME_GRACE_PERIOD_SLUG,
  label: i18n?.['settings.uptime-grace-period.label']?.[lang],
  description: i18n?.['settings.uptime-grace-period.desc']?.[lang],
  type: 'select',
  storage: 'media_server',
  defaultValue: '5m',
  options: UPTIME_INTERVAL_OPTIONS,
})
