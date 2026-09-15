import { useSelector } from 'react-redux'

import { useStrings } from '../../../../hooks/useStrings'
import { mediaServerUserSelectors } from '../../../../store/slices/mediaServerUser'
import { cloudUserSelectors } from '../../../../store/slices/cloudUser'
import MenuButton from '../../../interaction/MenuButton'
import Icon from '../../../typography/Icon'

import ConnectionPath, { useConnectionPath } from './ConnectionPath'

import i18n from '../i18n'

import './CloudStatusIcon.css'

const STATUS_DOTS = {
  connected: 'connected',
  loading: 'loading',
  not_connected: 'not-connected',
} as const

const CloudStatusIcon = () => {
  const mediaServerStatusLoading = useSelector(mediaServerUserSelectors.loading)
  const mediaServerStatusConnected = useSelector(mediaServerUserSelectors.loggedIn)
  const currentMediaServerUser = useSelector(mediaServerUserSelectors.current)
  const cloudUserLoading = useSelector(cloudUserSelectors.loading)
  const cloudServicesConnected = useSelector(cloudUserSelectors.loggedIn)
  const t = useStrings(i18n)
  const { path } = useConnectionPath()

  const getMediaServerStatus = () => {
    if (mediaServerStatusConnected) {
      return STATUS_DOTS.connected
    }
    if (mediaServerStatusLoading) {
      return STATUS_DOTS.loading
    }
    return STATUS_DOTS.not_connected
  }

  const getCloudStatus = () => {
    if (cloudServicesConnected) {
      return STATUS_DOTS.connected
    }
    if (cloudUserLoading) {
      return STATUS_DOTS.loading
    }
    return STATUS_DOTS.not_connected
  }

  // Both status getters return a STATUS_DOTS value, so every key they compose is one the list declares
  const dotLabel = (status: (typeof STATUS_DOTS)[keyof typeof STATUS_DOTS]) => t(`cloud-status-icon.dots.${status}`)

  const cloudLabel = () => (
    currentMediaServerUser?.designation === 'guest_account'
      ? t('cloud-status-icon.guest-account')
      : dotLabel(getCloudStatus())
  )

  return (
    <MenuButton
      className="cloud-status-icon"
      solid={false}
      size="m"
      align={'right'}
      title={t('cloud-status-icon.title')}
      icon={
        <div className="status-dots">
          <div
            className="status-dot"
            title={`${t('cloud-status-icon.cloud-services.title')}: ${cloudLabel()}`}
            data-status={getCloudStatus()}
          />
          <div
            className="status-dot"
            title={`${t('cloud-status-icon.media-server.title')}: ${dotLabel(getMediaServerStatus())}`}
            data-status={getMediaServerStatus()}
          />
        </div>
      }
    >
      <MenuButton.Section className="current-status">
        <div className="server" data-service="cloud">
          <p className="server-name">
            <Icon fa="fas fa-cloud" />
            {t('cloud-status-icon.cloud-services.title')}
          </p>
          <p className="realtime">
            {cloudLabel()}
            {getCloudStatus() === STATUS_DOTS.connected && <Icon fa="fas fa-check success-check" />}
          </p>
        </div>
        <div className="server" data-service="media-server">
          <p className="server-name">
            <Icon fa="fas fa-home" />
            {t('cloud-status-icon.media-server.title')}
          </p>
          {/* A known path says more than "connected" does; the plain line stands in where there is none */}
          {path
            ? <ConnectionPath />
            : (
              <p className="realtime">
                {dotLabel(getMediaServerStatus())}
                {getMediaServerStatus() === STATUS_DOTS.connected && <Icon fa="fas fa-check success-check" />}
              </p>
            )}
        </div>
      </MenuButton.Section>
    </MenuButton>
  )
}

export default CloudStatusIcon
