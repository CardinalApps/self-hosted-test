import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const CLOUD_ACCOUNTS_CAN_JOIN_SLUG = 'cloud_accounts_can_join'

/*
 * Read during a Cardinal account sign-in by someone who has no account on this server yet. Signing
 * in with an account that already exists here, and claiming an unclaimed server, both happen before
 * this is consulted and are unaffected by it.
 */
export const cloudAccountsCanJoinFactory: SettingsFieldFactory = (app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: CLOUD_ACCOUNTS_CAN_JOIN_SLUG,
  label: i18n?.['settings.cloud-accounts-can-join.label']?.[lang],
  description: i18n?.['settings.cloud-accounts-can-join.desc']?.[lang],
  type: 'toggle',
  storage: 'media_server',
  defaultValue: true,
})
