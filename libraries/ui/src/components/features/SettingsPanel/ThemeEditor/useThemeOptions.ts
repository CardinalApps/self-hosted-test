import { useSelector } from 'react-redux'

import { asCustomThemes } from '@cardinalapps/app-settings/src/common/custom_themes'
import { themeFactory } from '@cardinalapps/app-settings/src/common/theme'
import type { SupportedCardinalApp } from '@cardinalapps/app-settings/src/types'

import { settingsSelectors } from '../../../../store/slices/settings'

export const BUILT_IN_THEME_OPTIONS = themeFactory(
  undefined as unknown as SupportedCardinalApp,
  'en',
).options as Record<string, string>

/**
 * The themes the `theme` setting can choose between, value to name: the built-in themes, then
 * each of the account's custom themes as `custom:<id>`.
 */
const useThemeOptions = (): Record<string, string> => {
  const { custom_themes: stored } = useSelector(settingsSelectors.current) as { custom_themes?: unknown }

  return {
    ...BUILT_IN_THEME_OPTIONS,
    ...Object.fromEntries(asCustomThemes(stored).map((customTheme) => [`custom:${customTheme.id}`, customTheme.name])),
  }
}

export default useThemeOptions
