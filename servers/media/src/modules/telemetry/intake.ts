import { Endpoint, MixedAppEnv, fetchIntakeAPI } from '@cardinalapps/topology/dist/cjs'

import { getCurrentMode } from '../../utils/env'

/**
 * Posts to the intake server.
 *
 * This deliberately does not go through `utils/cloud`, whose `outboundHeaders()`
 * merges a header identifying this installation into every outbound request.
 * Telemetry carries no installation identity, so it builds its own headers -
 * which, for an unauthenticated JSON post, means none beyond the content type
 * that the fetch wrapper adds.
 */
export async function postToIntake(endpoint: Endpoint, body: Record<string, unknown>): Promise<void> {
  await fetchIntakeAPI(endpoint, 'POST', getCurrentMode() as MixedAppEnv, {
    headers: {},
    body,
  })
}
