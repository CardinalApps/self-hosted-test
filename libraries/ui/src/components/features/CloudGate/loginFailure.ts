import type { GateFailure } from './phase'

/*
 * What the login thunk's rejection means for the gate. The local IDP's /auth/login folds every
 * unlinked-account reason (no link, no seat, no invitation, role denial) into a 403; anything else
 * — a cloud outage, a dropped connection — is the gate's own problem, not the account's.
 */
export const classifyLoginFailure = (rejection: unknown): GateFailure => {
  const status = (rejection as { status?: number } | undefined)?.status

  return status === 403 ? 'unlinked' : 'connect-error'
}
