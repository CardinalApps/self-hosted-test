import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const ENABLE_UPTIME_SLUG = 'enable_uptime'

/*
 * Written by the Media Server rather than the client: enabling Uptime mints a credential with
 * Cardinal Cloud and can fail, so the Admin app posts to the uptime endpoints and reads the outcome
 * back from here.
 */
export const enableUptimeFactory: SettingsFieldFactory = (_app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: ENABLE_UPTIME_SLUG,
  label: i18n?.['settings.enable-uptime.label']?.[lang],
  description: i18n?.['settings.enable-uptime.desc']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  defaultValue: false,
})
