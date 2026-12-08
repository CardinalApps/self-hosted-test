import type { MediaServerCapability } from '@cardinalapps/access-control/src'

// What a page asks of the account: one capability, or any one of several.
export type PageAccess = MediaServerCapability | { anyOf: MediaServerCapability[] }

export type CapabilityCheck = (capability: MediaServerCapability) => boolean

export const allows = (access: PageAccess | undefined, has: CapabilityCheck) => {
  if (!access) {
    return true
  }

  return typeof access === 'string' ? has(access) : access.anyOf.some(has)
}

// The capabilities a refused page names.
export const asked = (access: PageAccess): MediaServerCapability[] => (typeof access === 'string' ? [access] : access.anyOf)
