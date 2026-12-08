import { useStrings } from '../../../../hooks/useStrings'
import MenuButton from '../../../interaction/MenuButton'
import Icon from '../../../typography/Icon'

import ConnectionPath, { useConnectionPath } from './ConnectionPath'
import useConnectionStatus, { STATUS_DOTS } from './useConnectionStatus'
import type { ConnectionStatus } from './useConnectionStatus'

import i18n from '../i18n'

import './CloudStatusIcon.css'

const CloudStatusIcon = () => {
  const t = useStrings(i18n)
  const { path } = useConnectionPath()
  const { mediaServer, cloud, guest } = useConnectionStatus()

  const getMediaServerStatus = () => mediaServer

  const getCloudStatus = () => cloud

  // Both status getters return a STATUS_DOTS value, so every key they compose is one the list declares
  const dotLabel = (status: ConnectionStatus) => t(`cloud-status-icon.dots.${status}`)

  const cloudLabel = () => (
    guest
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
