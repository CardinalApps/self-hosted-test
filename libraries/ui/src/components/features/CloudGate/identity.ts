import type { MediaServerLoginArgs } from '../../../store/slices/mediaServerUser/thunks/login'
import type { UserType } from '../../../types/user'

import type { RememberedServerUser } from './memory'

/*
 * Who the gate signs in as once a server answers. Every one of them ends in a session with the
 * Media Server's own (local) IDP:
 *
 * - `cardinal`: the local user linked to the signed-in Cardinal account, through the cloud token;
 * - `guest`: the server's Guest Account, by its local user id;
 * - `local`: a local account's username and password, held only for the one sign-in;
 * - `resume`: whoever the stored session already belongs to, without signing in again.
 */
export type GateIdentity =
  | { kind: 'cardinal' }
  | { kind: 'guest', localUserId: string }
  | { kind: 'local', username: string, password: string }
  | { kind: 'resume' }

export const loginArgsFor = (identity: GateIdentity, cloudToken: string | null | undefined): MediaServerLoginArgs => {
  switch (identity.kind) {
    case 'guest':
      return { userId: identity.localUserId }
    case 'local':
      return { username: identity.username, password: identity.password }
    default:
      return { cardinalSSOToken: cloudToken ?? undefined }
  }
}

/* What the gate keeps of a sign-in that went through: who, never how. A user the server did not
   name is not worth a row, since nothing could sign in as it again. */
export const rememberedUserFor = (
  identity: GateIdentity,
  user: UserType | undefined,
  usedAt: number = Date.now(),
): RememberedServerUser | undefined => {
  const localUserId = user?.userId

  if (!localUserId || identity.kind === 'resume') {
    return undefined
  }

  if (identity.kind === 'guest' || user.designation === 'guest_account') {
    return { kind: 'guest', localUserId, usedAt }
  }

  if (identity.kind === 'local') {
    return {
      kind: 'local',
      localUserId,
      username: user.username || identity.username,
      name: user.cachedCloudUser?.publicName || undefined,
      usedAt,
    }
  }

  return {
    kind: 'cardinal',
    localUserId,
    cloudUserId: user.cardinalId || undefined,
    name: user.cachedCloudUser?.publicName || undefined,
    usedAt,
  }
}
