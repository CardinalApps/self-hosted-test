import { useSelector } from 'react-redux'
import { getSetting } from '@cardinalapps/app-settings/src'
import type { AllSettingsSlugs } from '@cardinalapps/app-settings/src'

import useSaveSetting from '../../../components/features/SettingsPanel/useSaveSetting'
import type { CardinalApp } from '../../../lib/env/cardinal'
import { settingsSelectors } from '../../../store/slices/settings'

/*
  One setting as the settings page shows it: the value in the store (its default until the server's
  arrives) and a save that routes by the field's storage, as the legacy panel does. A failed save
  leaves the store, and so the control, as it was.
*/
export const useSetting = <T>(slug: AllSettingsSlugs, app: CardinalApp) => {
  const settings = useSelector(settingsSelectors.current)
  const save = useSaveSetting(app)
  const field = getSetting(slug)?.(app, 'en')
  const value = (settings[slug] ?? field?.defaultValue) as T

  return [value, (next: T) => save(slug, next, { storage: field?.storage })] as const
}
