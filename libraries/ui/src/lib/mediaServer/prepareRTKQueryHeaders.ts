import { CARDINAL_APP_HEADER } from './mediaServerAPI'
import { mediaServerAuthHeaders } from './mediaServerAuthHeaders'

/**
 * Sets the headers needed in RTK Query for Media Server auth.
 */
export const prepareRTKQueryHeaders = async (headers, { getState }) => {
  const authHeaders = await mediaServerAuthHeaders()
  const store = getState()

  Object.keys(authHeaders).forEach((key) => {
    headers.set(key, authHeaders[key])
  })

  headers.set(CARDINAL_APP_HEADER, store?.app?.app)

  return headers
}
