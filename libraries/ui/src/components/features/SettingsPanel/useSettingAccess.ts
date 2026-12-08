import { useCallback } from 'react'
import { getScopedSlugs } from '@cardinalapps/app-settings/src'

import useHasCapability from '../../../hooks/useHasCapability'

// Settings that belong to the whole install rather than to one account
const serverScopedSlugs = getScopedSlugs('en', 'server')

export const isServerScopedSetting = (slug: string) => serverScopedSlugs.includes(slug)

/**
 * Whether the account may change a setting. Settings that belong to the whole install need
 * `ServerSettings.Update`: the server answers anyone else's write with a 403.
 */
const useSettingAccess = () => {
  const canUpdateServerSettings = useHasCapability('ServerSettings.Update')

  return useCallback((slug: string) => canUpdateServerSettings || !isServerScopedSetting(slug), [canUpdateServerSettings])
}

export default useSettingAccess
