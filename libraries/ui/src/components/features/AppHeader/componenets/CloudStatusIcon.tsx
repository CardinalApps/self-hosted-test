import { useSelector } from 'react-redux'

import { settingsSelectors } from '../../../../store/slices/settings'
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
  const { lang } = useSelector(settingsSelectors.current)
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

  return (
    <MenuButton
      className="cloud-status-icon"
      solid={false}
      size="m"
      align={'right'}
      title={i18n['cloud-status-icon.title']['en']}
      icon={
        <div className="status-dots">
          <div
            className="status-dot"
            title={`${i18n['cloud-status-icon.cloud-services.title'][lang]}: ${currentMediaServerUser?.designation === 'guest_account' ? i18n['cloud-status-icon.guest-account'][lang] : i18n[`cloud-status-icon.dots.${getCloudStatus()}`][lang]}`}
            data-status={getCloudStatus()}
          />
          <div
            className="status-dot"
            title={`${i18n['cloud-status-icon.media-server.title'][lang]}: ${i18n[`cloud-status-icon.dots.${getMediaServerStatus()}`][lang]}`}
            data-status={getMediaServerStatus()}
          />
        </div>
      }
    >
      <MenuButton.Section className="current-status">
        <div className="server" data-service="cloud">
          <p className="server-name">
            <Icon fa="fas fa-cloud" />
            {i18n['cloud-status-icon.cloud-services.title'][lang]}
          </p>
          <p className="realtime">
            {currentMediaServerUser?.designation === 'guest_account' ? i18n['cloud-status-icon.guest-account'][lang] : i18n[`cloud-status-icon.dots.${getCloudStatus()}`][lang]}
            {getCloudStatus() === STATUS_DOTS.connected && <Icon fa="fas fa-check success-check" />}
          </p>
        </div>
        <div className="server" data-service="media-server">
          <p className="server-name">
            <Icon fa="fas fa-home" />
            {i18n['cloud-status-icon.media-server.title'][lang]}
          </p>
          {/* A known path says more than "connected" does; the plain line stands in where there is none */}
          {path
            ? <ConnectionPath />
            : (
              <p className="realtime">
                {i18n[`cloud-status-icon.dots.${getMediaServerStatus()}`][lang]}
                {getMediaServerStatus() === STATUS_DOTS.connected && <Icon fa="fas fa-check success-check" />}
              </p>
            )}
        </div>
      </MenuButton.Section>
    </MenuButton>
  )
}

export default CloudStatusIcon
