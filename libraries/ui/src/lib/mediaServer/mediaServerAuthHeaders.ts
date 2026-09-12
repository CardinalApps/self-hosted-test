import { CLOUD_TOKEN_HEADER } from '@cardinalapps/topology/src/media-server/edge/mediaServerAPI'

import { JWT_TYPE, authorizedFetchHeaders } from '../auth/jwt'
import { cloudBearerTokenProvider } from '../auth/cloudBearerToken'

/*
 * The headers a Media Server request travels under, with the cloud tolkien taken from the renewing
 * read rather than straight out of storage. A caller that sets the header itself is the reason
 * topology's fetcher never gets to fill it in, so it has to do the same waiting the fetcher would:
 * an expired tolkien is what the relay turns away, and a burst of them is a burst of 401s.
 */
export const mediaServerAuthHeaders = async (): Promise<Record<string, string>> => {
  const headers = authorizedFetchHeaders(JWT_TYPE.MEDIA_SERVER_USER) as Record<string, string>
  const cloudToken = await cloudBearerTokenProvider()

  if (cloudToken) {
    headers[CLOUD_TOKEN_HEADER] = cloudToken
  } else {
    delete headers[CLOUD_TOKEN_HEADER]
  }

  return headers
}
