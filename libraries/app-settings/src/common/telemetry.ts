import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const TELEMETRY_SLUG = 'telemetry'

export const telemetryFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: TELEMETRY_SLUG,
  label: i18n?.['settings.telemetry.label']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  // Telemetry is opt-in: an install that never completes the setup wizard stays off
  defaultValue: false,
  description: i18n?.['settings.telemetry.desc']?.[lang],
})
