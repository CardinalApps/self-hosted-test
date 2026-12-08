import type { GateFailure } from './phase'
import type { GateIdentity } from './identity'

/*
 * What the login thunk's rejection means for the gate. The local IDP's /auth/login folds every
 * unlinked-account reason (no link, no seat, no invitation, role denial) into a 403; anything else
 * — a cloud outage, a dropped connection — is the gate's own problem, not the account's.
 *
 * The same 403 for a local account or Guest is the server refusing that account: a wrong username
 * or password, a disabled account, or Guest turned off since the list was read. There is no link
 * involved, so it is not reported as one.
 */
export const classifyLoginFailure = (rejection: unknown, identity?: GateIdentity['kind']): GateFailure => {
  const status = (rejection as { status?: number } | undefined)?.status

  if (status !== 403) {
    return 'connect-error'
  }

  return identity === 'local' || identity === 'guest' ? 'sign-in-refused' : 'unlinked'
}
