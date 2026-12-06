import { useSelector } from 'react-redux'
import { getSetting } from '@cardinalapps/app-settings/src'
import type { AllSettingsSlugs } from '@cardinalapps/app-settings/src'
import useSaveSetting from '@cardinalapps/ui/src/components/features/SettingsPanel/useSaveSetting'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

/*
  One setting as the panel shows it: the value in the store (its default until the server's
  arrives) and a save that routes by the field's storage, as the legacy panel does.
*/
export const useSetting = <T>(slug: AllSettingsSlugs) => {
  const settings = useSelector(settingsSelectors.current)
  const save = useSaveSetting(CardinalApp.MUSIC)
  const field = getSetting(slug)?.(CardinalApp.MUSIC, 'en')
  const value = (settings[slug] ?? field?.defaultValue) as T

  return [value, (next: T) => save(slug, next, { storage: field?.storage })] as const
}
