import { DEMO_MEDIA_SERVER, demoServesApp } from '@cardinalapps/topology/src/media-server/demo'

import type { CardinalApp } from '../../../lib/env/cardinal'
import type { Languages } from '../../../types/i18n'

import type { LastConnection } from './memory'
import type { CloudServerOption } from './servers'

import i18n from './i18n'

/*
 * The gate's key for the demo, where every other server is keyed by its instance id. The demo's own
 * id is never asked for: it is not on any account's claims, and nothing dials it through the
 * matchmaker.
 */
export const DEMO_INSTANCE_ID = 'cardinal-demo'

export const demoServerOption = (lang: Languages): CloudServerOption => ({
  instanceId: DEMO_INSTANCE_ID,
  name: i18n['cloud-gate.demo.name'][lang],
  connectable: true,
  demo: true,
})

// The picker's rows: the account's own servers, then the demo in the apps it has content for.
export const withDemo = (servers: CloudServerOption[], app: CardinalApp, lang: Languages): CloudServerOption[] =>
  demoServesApp(app) ? [...servers, demoServerOption(lang)] : servers

export const demoConnection = (name: string): LastConnection => ({
  instanceId: DEMO_INSTANCE_ID,
  name,
  origin: DEMO_MEDIA_SERVER.origin,
  kind: 'direct',
  demo: true,
})
