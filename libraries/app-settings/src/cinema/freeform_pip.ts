import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const FREEFORM_PIP = 'freeform_pip'

export const freeformPipFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: FREEFORM_PIP,
  label: i18n?.['settings.freeform-pip.label']?.[lang],
  description: i18n?.['settings.freeform-pip.desc']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  defaultValue: false,
})
