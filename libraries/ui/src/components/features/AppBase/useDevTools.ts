import { useState } from 'react'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { getJwt, JWT_TYPE } from '../../../lib/auth/jwt'
import { globalActions } from '../../../store/constants/actions'
import { cloudUserSelectors } from '../../../store/slices/cloudUser'
import refreshCloudToken from '../../../store/slices/cloudUser/thunks/refreshToken'
import { mediaServerUserSelectors } from '../../../store/slices/mediaServerUser'
import refreshToken from '../../../store/slices/mediaServerUser/thunks/refreshToken'

// The routes the developer tools offer to go to.
export const DEV_TOOLS_ROUTES = ['/', '/login', '/custom-public', '/custom-private', '/invalid-url'] as const

/**
 * What the developer tools panel shows and does (shown while the `developer_mode` setting is on):
 * who is signed in, a Redux action typed as JSON and dispatched as is, the JWTs to the clipboard,
 * forced token refreshes and a reset of the web app.
 */
export default function useDevTools() {
  const dispatch = useAppDispatch()
  const mediaServerUserLoggedIn = useSelector(mediaServerUserSelectors.loggedIn)
  const cloudUserLoggedIn = useSelector(cloudUserSelectors.loggedIn)
  const [typedAction, setTypedAction] = useState(`{ "type": "layout/setSidebarMode", "payload": "collapsed" }`)

  const dispatchTypedAction = () => {
    try {
      dispatch(JSON.parse(typedAction))
    } catch (error) {
      console.error(error)
    }
  }

  return {
    mediaServerUserLoggedIn,
    cloudUserLoggedIn,
    typedAction,
    setTypedAction,
    dispatchTypedAction,
    copyLocalToken: () => navigator.clipboard.writeText(getJwt(JWT_TYPE.MEDIA_SERVER_USER)),
    copyCloudToken: () => navigator.clipboard.writeText(getJwt(JWT_TYPE.CLOUD_USER)),
    refreshLocalToken: () => dispatch(refreshToken()),
    refreshCloudToken: () => dispatch(refreshCloudToken()),
    reset: () => dispatch({ type: globalActions.RESET }),
  }
}
