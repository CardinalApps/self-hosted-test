import type { ResumeMode } from './resume'

/* Why the gate stopped short of handing the app a working connection. Each one is a different
   thing for the user to go do, which is why they are not folded into one error. */
export type GateFailure =
  | 'server-offline'
  | 'relay-quota'
  | 'relay-limit'
  | 'unlinked'
  | 'connect-error'
  // A local account or Guest refused by the server; never the Cardinal account, whose refusal is `unlinked`.
  | 'sign-in-refused'

export type SessionState = 'resuming' | 'signed-out' | 'signed-in'
export type ServersState = 'idle' | 'loading' | 'error' | 'loaded'
export type ConnectionState = 'idle' | 'connecting' | 'ready'

/* The two halves of reaching a server, told apart because they fail differently: a dial that never
   lands is the server's or the network's problem, and a refused login is the account's. */
export type GateConnectionStage = 'dialing' | 'signing-in'

/*
 * What the gate puts on screen. The server list is the screen whenever the app is not: signing in,
 * loading the account's servers, connecting to one and failing to are all states of the list, not
 * screens of their own.
 */
export type GatePhase = 'resuming-connection' | 'choosing' | 'ready'

export type GatePhaseInput = {
  connection: ConnectionState,
  failure?: GateFailure,
  // What last time's connection let the gate skip, while that shortcut is still standing.
  resume?: ResumeMode,
}

/* A resume outranks the walk it is skipping, but never a failure: the moment the shortcut turns
   out to be wrong the gate is back to whatever the walk running behind it has reached. */
export const gatePhase = ({ connection, failure, resume }: GatePhaseInput): GatePhase => {
  if (failure) {
    return 'choosing'
  }

  if (resume === 'app' || connection === 'ready') {
    return 'ready'
  }

  return resume === 'connect' ? 'resuming-connection' : 'choosing'
}

/*
 * The My servers section's own state. It comes from the Cardinal account, so every way of not
 * having that account's list is a state of the section, and the rest of the list (the demo) stays
 * usable through all of them.
 */
export type MyServersState =
  | 'bootstrapping'
  | 'signed-out'
  | 'loading'
  | 'cloud-unreachable'
  | 'empty'
  | 'listed'

export const myServersState = (session: SessionState, servers: ServersState, count: number): MyServersState => {
  if (session === 'resuming') {
    return 'bootstrapping'
  }

  if (session === 'signed-out') {
    return 'signed-out'
  }

  if (servers === 'error') {
    return 'cloud-unreachable'
  }

  if (servers !== 'loaded') {
    return 'loading'
  }

  return count === 0 ? 'empty' : 'listed'
}

/* The offline copy sends the user to the Remote Access guide, which is no help with the demo: it is
   Cardinal's server, so its failures all read as the general one. */
export const displayedFailure = (failure: GateFailure, demo: boolean): GateFailure =>
  demo && failure === 'server-offline' ? 'connect-error' : failure
