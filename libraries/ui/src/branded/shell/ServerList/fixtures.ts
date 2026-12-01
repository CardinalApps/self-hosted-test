import type { ServerListSections, ServerRow } from '../../../components/features/CloudGate/serverList'
import type { MyServersState } from '../../../components/features/CloudGate/phase'

// Rows and lists as the headless server list hands them over, for stories and tests.

export const serverRow = (overrides: Partial<ServerRow> & { name?: string } = {}): ServerRow => {
  const instanceId = overrides.instanceId ?? `inst-${(overrides.name ?? 'basement').toLowerCase().replace(/\W+/g, '-')}`
  const name = overrides.name ?? 'Basement'

  return {
    instanceId,
    server: { instanceId, name, connectable: overrides.connectable ?? true, demo: overrides.demo },
    name,
    demo: false,
    connectable: true,
    status: 'reachable',
    path: 'direct',
    current: false,
    connection: 'idle',
    ...overrides,
  }
}

export const demoRow = (overrides: Partial<ServerRow> = {}): ServerRow => serverRow({
  instanceId: 'cardinal-demo',
  name: 'Cardinal Demo',
  demo: true,
  hostedBy: 'Cardinal Apps Inc.',
  status: 'reachable',
  ...overrides,
})

export const accountRows: ServerRow[] = [
  serverRow({
    name: 'Basement',
    hostedBy: 'Brian',
    status: 'on-this-network',
    current: true,
    lastUser: { kind: 'cardinal', localUserId: 'local-1', name: 'Brian', usedAt: 1 },
  }),
  serverRow({
    name: 'Cottage',
    hostedBy: 'Dana',
    status: 'remote-access',
    path: 'relay',
    lastUser: { kind: 'guest', localUserId: 'local-guest', usedAt: 1 },
  }),
  serverRow({ name: 'Office NAS', status: 'checking', path: undefined }),
  serverRow({ name: 'Old laptop', status: 'offline', path: undefined, lastUser: { kind: 'local', localUserId: 'local-9', username: 'kids', usedAt: 1 } }),
]

export const sections = (state: MyServersState, rows: ServerRow[] = accountRows, demo: ServerRow | null = demoRow()): ServerListSections => ({
  mine: { state, rows: state === 'listed' ? rows : [] },
  public: { rows: demo ? [demo] : [] },
})

export const LONG_NAME = 'The media server in the basement closet under the stairs, beside the boiler'
