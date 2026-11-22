import type { CloudServerOption } from './servers'
import type { ResumeMode } from './resume'

/* Why the gate stopped short of handing the app a working connection. Each one is a different
   thing for the user to go do, which is why they are not folded into one error. */
export type GateFailure =
  | 'server-offline'
  | 'relay-quota'
  | 'relay-limit'
  | 'unlinked'
  | 'connect-error'

export type GatePhase =
  | 'resuming'
  | 'resuming-connection'
  | 'signed-out'
  | 'loading-servers'
  | 'cloud-unreachable'
  | 'no-servers'
  | 'picking'
  | 'connecting'
  | 'ready'
  | GateFailure

export type SessionState = 'resuming' | 'signed-out' | 'signed-in'
export type ServersState = 'idle' | 'loading' | 'error' | 'loaded'
export type ConnectionState = 'idle' | 'connecting' | 'ready'

export type CloudGateInput = {
  session: SessionState,
  servers: ServersState,
  serverOptions: CloudServerOption[],
  selectedInstanceId?: string,
  connection: ConnectionState,
  failure?: GateFailure,
  // What last time's connection let the gate skip, while that shortcut is still standing.
  resume?: ResumeMode,
  // The selected server is the public demo.
  demo?: boolean,
}

/*
 * The single decision of which screen the gate is showing. It lives apart from the component
 * because the order of these checks is the whole behaviour: a signed-out visitor is never shown a
 * connection error left over from a previous server, and a failure always outranks the spinner
 * that was running when it happened.
 */
export const gatePhase = (input: CloudGateInput): GatePhase => {
  /* A resume outranks the walk it is skipping, because none of the state below it has been asked
     for yet. It never outranks a failure: the moment the shortcut turns out to be wrong the gate
     is back to whatever the walk running behind it has reached. */
  if (!input.failure) {
    if (input.resume === 'app') {
      return 'ready'
    }

    if (input.resume === 'connect') {
      return 'resuming-connection'
    }
  }

  /* A visitor on the demo has no account, so there is no server list to wait on: the demo is
     reached straight from the landing, and its failures are reported in place of the landing. */
  if (input.demo && input.session !== 'signed-in') {
    if (input.failure) {
      return input.failure
    }

    return input.connection === 'ready' ? 'ready' : 'connecting'
  }

  if (input.session === 'resuming') {
    return 'resuming'
  }

  if (input.session === 'signed-out') {
    return 'signed-out'
  }

  if (input.servers === 'error') {
    return 'cloud-unreachable'
  }

  if (input.servers !== 'loaded') {
    return 'loading-servers'
  }

  if (input.failure) {
    return input.failure
  }

  if (input.connection === 'ready') {
    return 'ready'
  }

  if (input.selectedInstanceId) {
    return 'connecting'
  }

  return input.serverOptions.length === 0 ? 'no-servers' : 'picking'
}

// The gate is out of the way only once the app below it is actually reachable.
export const isMounted = (phase: GatePhase): boolean => phase === 'ready'
