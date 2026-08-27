import type { CloudServerOption } from './servers'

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
}

/*
 * The single decision of which screen the gate is showing. It lives apart from the component
 * because the order of these checks is the whole behaviour: a signed-out visitor is never shown a
 * connection error left over from a previous server, and a failure always outranks the spinner
 * that was running when it happened.
 */
export const gatePhase = (input: CloudGateInput): GatePhase => {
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
