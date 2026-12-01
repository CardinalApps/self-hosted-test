import type { StatusTone } from '@cardinalapps/branding/status'

import type { ServerRowStatus } from '../../../components/features/CloudGate/rowProbe'

/*
 * A row's check as a status's tone. Answering, by any path, is good; a server that answers but
 * cannot be used through the relay right now, or that is connected to Cardinal and silent, is a
 * warning; only the matchmaker saying it is offline is bad.
 */
export const ROW_STATUS_TONE: Record<ServerRowStatus, StatusTone> = {
  checking: 'busy',
  'on-this-network': 'good',
  reachable: 'good',
  'remote-access': 'good',
  'relay-quota': 'warning',
  'relay-limit': 'warning',
  offline: 'bad',
  'not-responding': 'warning',
  'no-remote-access': 'info',
  unknown: 'info',
}
