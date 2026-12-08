import { myServersState, displayedFailure } from './phase'
import type { ConnectionState, GateConnectionStage, GateFailure, MyServersState, ServersState, SessionState } from './phase'
import type { RowProbe, ServerRowStatus } from './rowProbe'
import type { CloudServerOption } from './servers'
import type { RememberedServerUser } from './memory'
import type { PublicUsersSummary } from './publicUsers'
import type { GateIdentity } from './identity'
import { continueIdentity } from './whosWatching'

// The demo's host. A person's server never names its owner: the list is open to anyone who opens the page.
export const DEMO_HOSTED_BY = 'Cardinal Apps Inc.'

// Where a row stands with the runtime: untouched, on its way in, refused, or the one the app is on.
export type ServerRowConnection = 'idle' | GateConnectionStage | 'failed' | 'connected'

export type ServerRow = {
  instanceId: string,
  // The server as the runtime takes it back, for `connect`.
  server: CloudServerOption,
  // The server's own name once it has answered, the account's copy of it until then.
  name: string,
  demo: boolean,
  // False for a claimed server holding no Remote Access slot; choosing it asks the cloud again.
  connectable: boolean,
  lastSeen?: string,
  // The demo's only.
  hostedBy?: string,
  // How the row answered its check, when it did.
  path?: 'direct' | 'relay',
  status: ServerRowStatus,
  // The server's sign-in list from the row's check: undefined until asked, null when it did not answer.
  publicUsers?: PublicUsersSummary | null,
  // Who watched here last from this browser.
  lastUser?: RememberedServerUser,
  // The server the app is on, or the one just left with Switch server.
  current: boolean,
  connection: ServerRowConnection,
  // Set when `connection` is 'failed', already in the words that suit the row (the demo's offline is generic).
  failure?: GateFailure,
}

export type ServerListSections = {
  mine: { state: MyServersState, rows: ServerRow[] },
  // The demo, in the apps it has content for; empty in the rest.
  public: { rows: ServerRow[] },
}

export type ServerListInput = {
  session: SessionState,
  serversState: ServersState,
  servers: CloudServerOption[],
  demo?: CloudServerOption,
  probes: Record<string, RowProbe>,
  usersOf: (instanceId: string) => RememberedServerUser[],
  currentInstanceId?: string,
  selectedInstanceId?: string,
  connection: ConnectionState,
  stage: GateConnectionStage,
  failure?: GateFailure,
}

const rowConnection = (instanceId: string, input: ServerListInput): ServerRowConnection => {
  if (input.selectedInstanceId !== instanceId) {
    return 'idle'
  }

  if (input.failure) {
    return 'failed'
  }

  return input.connection === 'ready' ? 'connected' : input.stage
}

const rowFor = (server: CloudServerOption, input: ServerListInput): ServerRow => {
  const probe = input.probes[server.instanceId]
  const demo = Boolean(server.demo)
  const connection = rowConnection(server.instanceId, input)

  return {
    instanceId: server.instanceId,
    server,
    name: demo ? server.name : probe?.serverName || server.name,
    demo,
    connectable: server.connectable,
    lastSeen: server.lastSeen,
    hostedBy: demo ? DEMO_HOSTED_BY : undefined,
    path: probe?.path,
    status: probe?.status ?? 'checking',
    publicUsers: probe?.publicUsers,
    lastUser: demo ? undefined : input.usersOf(server.instanceId)[0],
    current: input.currentInstanceId === server.instanceId,
    connection,
    failure: connection === 'failed' ? displayedFailure(input.failure, demo) : undefined,
  }
}

/*
 * The list as two sections. My servers belongs to the Cardinal account, so it lists nothing while
 * no account is signed in, whatever is left over from one that was; its state says why it is
 * empty. Public is the demo, which needs no account.
 */
export const buildServerList = (input: ServerListInput): ServerListSections => {
  const mine = input.session === 'signed-in' ? input.servers.filter((server) => !server.demo) : []

  return {
    mine: {
      state: myServersState(input.session, input.serversState, mine.length),
      rows: mine.map((server) => rowFor(server, input)),
    },
    public: {
      rows: input.demo ? [rowFor(input.demo, input)] : [],
    },
  }
}

export type RowAction =
  // Already on its way in, or in.
  | { kind: 'none' }
  // Not dialable: only a fresh server list can say whether that changed.
  | { kind: 'reload' }
  // Connect, as `identity`; none for the demo, which always signs in with its public account.
  | { kind: 'connect', identity?: GateIdentity }
  // Nobody to continue as without asking: open "Who's watching".
  | { kind: 'choose-user' }

export type RowActionChecks = {
  cloudSignedIn: boolean,
  sessionLive: (instanceId: string) => boolean,
  // The server the gate remembers being on, which predates remembering who watched there.
  rememberedInstanceId?: string | null,
}

/*
 * What choosing a row does. It continues as the last one to watch there when that needs no input,
 * and asks otherwise. A failed row is chosen again like any other: that is its retry.
 */
export const rowAction = (row: ServerRow, checks: RowActionChecks): RowAction => {
  if (row.connection === 'dialing' || row.connection === 'signing-in' || row.connection === 'connected') {
    return { kind: 'none' }
  }

  if (row.demo) {
    return { kind: 'connect' }
  }

  if (!row.connectable) {
    return { kind: 'reload' }
  }

  const identity = continueIdentity(row.lastUser, {
    cloudSignedIn: checks.cloudSignedIn,
    sessionLive: checks.sessionLive(row.instanceId),
    assumeCardinal: !row.lastUser && checks.rememberedInstanceId === row.instanceId,
  })

  return identity ? { kind: 'connect', identity } : { kind: 'choose-user' }
}

// The demo signs in one way only, so it has no "Switch user".
export const canSwitchUser = (row: ServerRow): boolean => !row.demo && row.connectable
