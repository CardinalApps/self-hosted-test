import { RELAY_CLOUD_TOKEN_QUERY_PARAM } from '@cardinalapps/remote-access/src/constants'

import { getJWT, JWT_TYPE } from '../auth/jwt'

import { isRelayedConnection } from '../../../env'

/*
 * For a URL a media element loads itself — an <audio> src — rather than one the app fetches.
 * The element cannot set headers, so on the relay, which admits nothing without the cloud token,
 * the token goes in the query instead. A direct connection gets the URL back untouched: the
 * Media Server reads its own `?token=` and has no use for the cloud one.
 */
export const withRelayCredential = (url: string): string => {
  if (!isRelayedConnection()) {
    return url
  }

  const cloudToken = getJWT(JWT_TYPE.CLOUD_USER)

  if (!cloudToken) {
    return url
  }

  return `${url}${url.includes('?') ? '&' : '?'}${RELAY_CLOUD_TOKEN_QUERY_PARAM}=${encodeURIComponent(cloudToken)}`
}
