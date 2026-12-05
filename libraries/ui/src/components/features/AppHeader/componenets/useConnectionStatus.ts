import { useSelector } from 'react-redux'

import { cloudUserSelectors } from '../../../../store/slices/cloudUser'
import { mediaServerUserSelectors } from '../../../../store/slices/mediaServerUser'

export const STATUS_DOTS = {
  connected: 'connected',
  loading: 'loading',
  not_connected: 'not-connected',
} as const

export type ConnectionStatus = (typeof STATUS_DOTS)[keyof typeof STATUS_DOTS]

/**
 * The header's two statuses: the Media Server account's session and the Cardinal cloud account's,
 * each connected, loading or not connected, and whether the local account is the guest account
 * (which can't use cloud services).
 */
export default function useConnectionStatus() {
  const mediaServerStatusLoading = useSelector(mediaServerUserSelectors.loading)
  const mediaServerStatusConnected = useSelector(mediaServerUserSelectors.loggedIn)
  const currentMediaServerUser = useSelector(mediaServerUserSelectors.current)
  const cloudUserLoading = useSelector(cloudUserSelectors.loading)
  const cloudServicesConnected = useSelector(cloudUserSelectors.loggedIn)

  const getMediaServerStatus = (): ConnectionStatus => {
    if (mediaServerStatusConnected) {
      return STATUS_DOTS.connected
    }
    if (mediaServerStatusLoading) {
      return STATUS_DOTS.loading
    }
    return STATUS_DOTS.not_connected
  }

  const getCloudStatus = (): ConnectionStatus => {
    if (cloudServicesConnected) {
      return STATUS_DOTS.connected
    }
    if (cloudUserLoading) {
      return STATUS_DOTS.loading
    }
    return STATUS_DOTS.not_connected
  }

  return {
    mediaServer: getMediaServerStatus(),
    cloud: getCloudStatus(),
    guest: currentMediaServerUser?.designation === 'guest_account',
    // The local account is linked to a Cardinal account, so cloud services are expected to be there.
    linked: Boolean(currentMediaServerUser?.cardinalId),
  }
}
