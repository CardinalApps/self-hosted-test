import type { ResolvedConnection } from '@cardinalapps/remote-access/src/resolve'

export type ConnectionPathKind = 'lan' | 'wan' | 'direct' | 'relay'

/*
 * Which path the app is on. The env module has the word on what the requests are actually going
 * through, and it is only refined, never overruled, by the walk: a walk that found a direct path is
 * a promise until the gate has proven it and moved the app over. Direct without a walk on file is
 * a resumed visit, which knows it was direct last time but not whether that was the LAN or the WAN.
 */
export function connectionPath(
  kind: 'direct' | 'relay' | null,
  walked?: ResolvedConnection,
  cloudHosted = false,
): ConnectionPathKind | null {
  /* A cloud-hosted bundle whose env module has no word yet takes the walk's: that is Storybook,
     where the self-hosted env module stands in for the cloud one and the store is seeded by hand. */
  const effective = kind ?? (cloudHosted && walked && walked.kind !== 'offline' ? walked.kind : null)

  if (!effective) {
    return null
  }

  if (effective === 'relay') {
    return 'relay'
  }

  return walked?.kind === 'direct' ? walked.candidate.kind : 'direct'
}

// The host the origin names, for showing next to the path; the relay's per-instance path is noise
export const connectionHost = (origin: string): string => {
  try {
    return new URL(origin).host
  } catch {
    return origin
  }
}
