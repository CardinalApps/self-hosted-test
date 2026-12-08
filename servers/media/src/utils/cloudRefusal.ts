/*
 * Cardinal Cloud lets a server act for itself only with a sign-in to that same server. It refuses
 * any other token with this code: one from another Cardinal app, or a sign-in made before sign-ins
 * recorded their server. Only signing in to this server again gets one it accepts.
 */
export const INSTANCE_MISMATCH = 'instance_mismatch'

export const SIGN_IN_AGAIN_MESSAGE = 'Cardinal Cloud needs you to sign in to this server again. Sign out and sign back in with Cardinal to continue.'

export const CLAIM_NEEDS_SERVER_SIGN_IN = 'Cardinal Cloud claims this server only with a sign-in to this server itself, not one from another Cardinal app. Sign in to this server with Cardinal from a browser to claim it.'

type CloudRefusalBody = { code?: unknown, message?: unknown } | null | undefined

// The message to show for a refusal from the cloud IDP.
export const cloudRefusalMessage = (body: CloudRefusalBody, fallback: string): string => {
  if (body?.code === INSTANCE_MISMATCH) {
    return SIGN_IN_AGAIN_MESSAGE
  }

  return typeof body?.message === 'string' && body.message ? body.message : fallback
}

// The service is off here, but the cloud would not revoke its credential with the token it was given.
export const credentialKeptMessage = (service: string): string =>
  `${service} is off on this server, but Cardinal Cloud kept its credential because it needs you to sign in to this server again. Sign out and sign back in with Cardinal, then turn ${service} on and off again to release it.`
