import type { Meta, StoryObj } from '@storybook/react'

import { ServerRow } from './ServerRow'
import { demoRow, serverRow } from './fixtures'
import type { ServerRow as ServerRowModel } from '../../../components/features/CloudGate/serverList'
import type { ServerRowStatus } from '../../../components/features/CloudGate/rowProbe'
import type { GateFailure } from '../../../components/features/CloudGate/phase'

const noop = () => {}

const Rows = ({ rows }: { rows: ServerRowModel[] }) => (
  <ul className="m-0 flex max-w-[46rem] list-none flex-col gap-s p-m">
    {rows.map((row) => (
      <ServerRow key={row.instanceId} row={row} onChoose={noop} onSwitchUser={row.demo || !row.connectable ? undefined : noop} />
    ))}
  </ul>
)

const statuses: ServerRowStatus[] = [
  'checking',
  'on-this-network',
  'reachable',
  'remote-access',
  'relay-quota',
  'relay-limit',
  'offline',
  'not-responding',
  'no-remote-access',
  'unknown',
]

const failures: GateFailure[] = ['server-offline', 'relay-quota', 'relay-limit', 'unlinked', 'connect-error', 'sign-in-refused']

const meta = {
  title: 'Branded/Shell/Login/Server row',
  component: Rows,
} satisfies Meta<typeof Rows>

export default meta

type Story = StoryObj<typeof meta>

export const EveryStatus: Story = {
  args: {
    rows: statuses.map((status) => serverRow({
      instanceId: `status-${status}`,
      name: `Server ${statuses.indexOf(status) + 1}`,
      status,
      connectable: status !== 'no-remote-access',
      path: status === 'remote-access' ? 'relay' : undefined,
    })),
  },
}

export const Connecting: Story = {
  args: {
    rows: [
      serverRow({ instanceId: 'dialing', name: 'Basement', connection: 'dialing', hostedBy: 'Brian' }),
      serverRow({ instanceId: 'signing-in', name: 'Cottage', connection: 'signing-in', hostedBy: 'Dana' }),
      serverRow({ instanceId: 'connected', name: 'Office NAS', connection: 'connected', current: true, lastUser: { kind: 'cardinal', localUserId: 'l', name: 'Brian', usedAt: 1 } }),
      demoRow({ connection: 'dialing' }),
    ],
  },
}

export const Failures: Story = {
  args: {
    rows: [
      ...failures.map((failure) => serverRow({ instanceId: `failure-${failure}`, name: 'Basement', connection: 'failed', failure })),
      demoRow({ connection: 'failed', failure: 'connect-error' }),
    ],
  },
}

export const Demo: Story = { args: { rows: [demoRow()] } }
