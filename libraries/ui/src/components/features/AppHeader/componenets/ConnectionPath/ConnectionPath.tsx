import { useSelector } from 'react-redux'

import { useAppSelector } from '../../../../../hooks/useAppSelector'
import useMediaServerConnection from '../../../../../hooks/useMediaServerConnection'
import { appSelectors } from '../../../../../store/slices/app'
import { remoteAccessSelectors } from '../../../../../store/slices/remoteAccess'
import { settingsSelectors } from '../../../../../store/slices/settings'
import { StatusBadge } from '../../../RemoteAccessStatusIndicator/RemoteAccessStatusIndicator'

import { connectionHost, connectionPath } from './path'

import i18n from '../../i18n'

import './ConnectionPath.css'

/*
 * Which path a Cardinal-hosted app is reaching its Media Server over, and the host it is using.
 * Follows the connection as the dial walk moves it. Null path on a self-hosted app, which has no
 * path to speak of, and on a cloud app that is not pointed at a server yet.
 */
export const useConnectionPath = () => {
  const { origin, kind } = useMediaServerConnection()
  const walked = useAppSelector(remoteAccessSelectors.walkedTo(origin))
  const cloudHosted = useAppSelector(appSelectors.cloudHosted)

  return { path: connectionPath(kind, walked, cloudHosted), host: origin ? connectionHost(origin) : null }
}

// The path as a status line: the badge and the host
const ConnectionPath = () => {
  const { lang } = useSelector(settingsSelectors.current)
  const { path, host } = useConnectionPath()

  if (!path) {
    return null
  }

  return (
    <p className="connection-path" title={i18n[`connection-path.${path}`][lang]}>
      <StatusBadge state={path} />
      <span className="host">{host}</span>
    </p>
  )
}

export default ConnectionPath
