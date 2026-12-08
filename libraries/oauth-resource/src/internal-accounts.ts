/*
 * Client for the auth server's Managed Identity endpoints under /oauth/internal/accounts. For
 * Cardinal-hosted services only: a self-hosted Media Server gets the cloud account ID in its tokens'
 * `sub` and never calls these, and could not authenticate to them anyway.
 */

export type AccountState = 'active' | 'suspended'

export interface ServiceEntitlement {
  // What it unlocks is the service's own definition. Every entry may carry more fields of its own.
  entitled: boolean
  [field: string]: unknown
}

export interface NotesEntitlement extends ServiceEntitlement {
  historyQuotaBytes: number
}

// Keyed by scope family. Ignore families you do not know: adding one is not a breaking change.
export interface ServiceEntitlements {
  notes: NotesEntitlement
  [family: string]: ServiceEntitlement
}

export interface AccountStatus {
  // A suspended account still exists, so its data must never be purged.
  state: AccountState
  entitlements: ServiceEntitlements
}

export interface ResolvedAccount extends AccountStatus {
  // The cloud account ID. Keys the service's own records; never hand it to an OAuth client.
  userId: string
}

export type ResolveResult = { kind: 'found'; account: ResolvedAccount } | { kind: 'gone' } | { kind: 'unknown_subject' }

// `unknown_account` is distinct from `gone` on purpose: never purge data over an ID that was wrong.
export type StatusResult = { kind: 'found'; account: AccountStatus } | { kind: 'gone' } | { kind: 'unknown_account' }

// The auth server gave no answer. It says nothing about the account.
export class InternalAccountsUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InternalAccountsUnavailableError'
  }
}

export interface InternalAccountsClientOptions {
  authBaseUrl: string
  /*
   * Returns a Managed Identity token for the endpoints' audience
   * (api://cardinalapps.io/oauth-account-status), or the empty string to send no credential, which
   * only a local auth server outside production accepts. Kept as a function so the library needs no
   * Azure SDK.
   */
  getAccessToken: () => Promise<string>
  fetch?: typeof fetch
  requestTimeoutMs?: number
}

export interface InternalAccountsClient {
  // Turns a token's (client_id, pairwise sub) into the account. Callers cache answers for 5 minutes.
  resolve(clientId: string, sub: string): Promise<ResolveResult>
  // By cloud account ID, for work that starts from one, such as a deletion reaper.
  status(userId: string): Promise<StatusResult>
}

const DEFAULT_REQUEST_TIMEOUT_MS = 5_000
const ACCOUNT_STATES: readonly string[] = ['active', 'suspended']

export function createInternalAccountsClient(options: InternalAccountsClientOptions): InternalAccountsClient {
  const baseUrl = options.authBaseUrl.replace(/\/+$/, '')
  const fetchFn = options.fetch ?? globalThis.fetch
  const timeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS

  async function call(path: string, init: { method: 'GET' | 'POST'; body?: string }): Promise<Response> {
    try {
      const token = await options.getAccessToken()
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (token !== '') headers.Authorization = `Bearer ${token}`
      if (init.body !== undefined) headers['Content-Type'] = 'application/json'
      return await fetchFn(`${baseUrl}${path}`, { ...init, headers, signal: AbortSignal.timeout(timeoutMs) })
    } catch (err) {
      throw new InternalAccountsUnavailableError(err instanceof Error ? err.message : String(err))
    }
  }

  return {
    async resolve(clientId: string, sub: string): Promise<ResolveResult> {
      const res = await call('/oauth/internal/accounts/resolve', { method: 'POST', body: JSON.stringify({ clientId, sub }) })
      if (res.status === 410) return { kind: 'gone' }
      if (res.status === 404) return { kind: 'unknown_subject' }
      if (res.status !== 200) throw new InternalAccountsUnavailableError(`account resolve answered ${res.status}`)

      const body = (await res.json().catch(() => null)) as { userId?: unknown } | null
      const status = parseAccountStatus(body)
      if (!status || typeof body?.userId !== 'string' || body.userId === '') {
        throw new InternalAccountsUnavailableError('account resolve answered a malformed body')
      }
      return { kind: 'found', account: { userId: body.userId, ...status } }
    },

    async status(userId: string): Promise<StatusResult> {
      const res = await call(`/oauth/internal/accounts/${encodeURIComponent(userId)}/status`, { method: 'GET' })
      if (res.status === 410) return { kind: 'gone' }
      if (res.status === 404) return { kind: 'unknown_account' }
      if (res.status !== 200) throw new InternalAccountsUnavailableError(`account status answered ${res.status}`)

      const status = parseAccountStatus(await res.json().catch(() => null))
      if (!status) throw new InternalAccountsUnavailableError('account status answered a malformed body')
      return { kind: 'found', account: status }
    },
  }
}

function parseAccountStatus(body: unknown): AccountStatus | null {
  const record = body as { state?: unknown; entitlements?: unknown } | null
  if (typeof record?.state !== 'string' || !ACCOUNT_STATES.includes(record.state)) return null

  const entitlements = record.entitlements as Record<string, unknown> | undefined
  if (entitlements === null || typeof entitlements !== 'object') return null
  for (const entry of Object.values(entitlements)) {
    if (entry === null || typeof entry !== 'object' || typeof (entry as ServiceEntitlement).entitled !== 'boolean') return null
  }
  const notes = entitlements.notes as Partial<NotesEntitlement> | undefined
  if (typeof notes?.historyQuotaBytes !== 'number') return null

  return { state: record.state as AccountState, entitlements: entitlements as unknown as ServiceEntitlements }
}
