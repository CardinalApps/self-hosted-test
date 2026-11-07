// The Cardinal OAuth scope registry, after `x-scope-registry` in the auth server's OpenAPI spec.

export const CARDINAL_ISSUER = 'https://auth-api.cardinalapps.cloud'
export const NOTES_RESOURCE = 'https://notes-api.cardinalapps.cloud'
export const MEDIA_SERVER_RESOURCE_ZONE = 'connect.cardinalapps.host'

export type ScopeFamily = 'identity' | 'notes' | 'music' | 'photos' | 'video' | 'server' | 'calendar' | 'contacts' | (string & {})
// `first-party`: grantable to Cardinal's own seeded clients only.
export type ScopeStatus = 'grantable' | 'first-party' | 'reserved'
// `issuer`, `none`, `media-server`, `cardinal-hosted`, or a resource URI.
export type ScopeResource = 'issuer' | 'none' | 'media-server' | 'cardinal-hosted' | (string & {})

export interface ScopeRegistryEntry {
  // An exact scope, or `family:*` for every scope of a reserved family, the bare family name included
  // unless it has an entry of its own.
  scope: string
  family: ScopeFamily
  resource: ScopeResource
  status: ScopeStatus
}

export const SCOPE_REGISTRY: readonly ScopeRegistryEntry[] = [
  { scope: 'openid', family: 'identity', resource: 'issuer', status: 'grantable' },
  { scope: 'profile', family: 'identity', resource: 'issuer', status: 'grantable' },
  { scope: 'email', family: 'identity', resource: 'issuer', status: 'grantable' },
  { scope: 'offline_access', family: 'identity', resource: 'none', status: 'grantable' },
  { scope: 'notes', family: 'notes', resource: NOTES_RESOURCE, status: 'grantable' },
  { scope: 'notes:read', family: 'notes', resource: NOTES_RESOURCE, status: 'grantable' },
  { scope: 'music', family: 'music', resource: 'media-server', status: 'first-party' },
  { scope: 'music:*', family: 'music', resource: 'media-server', status: 'reserved' },
  { scope: 'photos:*', family: 'photos', resource: 'media-server', status: 'reserved' },
  { scope: 'video', family: 'video', resource: 'media-server', status: 'first-party' },
  { scope: 'video:*', family: 'video', resource: 'media-server', status: 'reserved' },
  { scope: 'server:*', family: 'server', resource: 'media-server', status: 'reserved' },
  { scope: 'calendar:*', family: 'calendar', resource: 'cardinal-hosted', status: 'reserved' },
  { scope: 'contacts:*', family: 'contacts', resource: 'cardinal-hosted', status: 'reserved' },
]

// Only what the registry states. `notes` "includes notes:read"; no family implies anything by its prefix alone.
export const SCOPE_IMPLICATIONS: Readonly<Record<string, readonly string[]>> = {
  notes: ['notes:read'],
}

const SCOPE_TOKEN = /^[a-z][a-z_]*(:[a-z][a-z_]*)?$/
const IDENTITY_SCOPES = new Set(SCOPE_REGISTRY.filter((entry) => entry.family === 'identity').map((entry) => entry.scope))

export function mediaServerResource(instanceId: string, zone: string = MEDIA_SERVER_RESOURCE_ZONE): string {
  return `https://${instanceId}.${zone}`
}

// RFC 6749 section 3.3: space-delimited. Duplicates and empty tokens are dropped, order is kept.
export function parseScope(scope: string | null | undefined): string[] {
  if (!scope) return []
  return [...new Set(scope.split(' ').filter((token) => token !== ''))]
}

export function formatScope(scopes: readonly string[]): string {
  return scopes.join(' ')
}

// The syntax of `OAuthScope`.
export function isScopeToken(scope: string): boolean {
  return SCOPE_TOKEN.test(scope)
}

export function scopeFamily(scope: string): ScopeFamily {
  if (IDENTITY_SCOPES.has(scope)) return 'identity'
  return scope.split(':', 1)[0]
}

// The non-identity families the scopes span. A token from the Cardinal issuer spans at most one.
export function scopeFamilies(scopes: readonly string[]): ScopeFamily[] {
  return [...new Set(scopes.map(scopeFamily).filter((family) => family !== 'identity'))]
}

export function lookupScope(scope: string): ScopeRegistryEntry | undefined {
  return (
    SCOPE_REGISTRY.find((entry) => entry.scope === scope) ??
    SCOPE_REGISTRY.find((entry) => entry.scope.endsWith(':*') && entry.family === scopeFamily(scope) && isScopeToken(scope))
  )
}

export function isGrantableScope(scope: string): boolean {
  return lookupScope(scope)?.status === 'grantable'
}

// The granted scopes plus every scope they imply.
export function effectiveScopes(granted: readonly string[]): Set<string> {
  const effective = new Set(granted)
  for (const scope of granted) {
    for (const implied of SCOPE_IMPLICATIONS[scope] ?? []) effective.add(implied)
  }
  return effective
}

export function hasScopes(granted: readonly string[], required: readonly string[]): boolean {
  const effective = effectiveScopes(granted)
  return required.every((scope) => effective.has(scope))
}

export function hasAnyScope(granted: readonly string[], anyOf: readonly string[]): boolean {
  const effective = effectiveScopes(granted)
  return anyOf.some((scope) => effective.has(scope))
}
