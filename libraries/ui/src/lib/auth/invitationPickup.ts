const STORAGE_KEY = 'cardinal.pending-invitation-code'
const PARAM = 'invite'

/* Captured at import time: the app shell redirects to its login screen before any component
   mounts, and the query string does not reliably survive that redirect. The code is then taken out
   of the address bar, where it would otherwise land in history, bookmarks and server logs. */
const captureFromUrl = (): void => {
  if (typeof window === 'undefined') {
    return
  }

  const url = new URL(window.location.href)
  const code = url.searchParams.get(PARAM)

  if (!code) {
    return
  }

  try {
    sessionStorage.setItem(STORAGE_KEY, code)
  } catch {
    // Storage can be unavailable (private windows); arriving without the express path is fine
  }

  url.searchParams.delete(PARAM)

  try {
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  } catch {
    // A sandboxed frame can refuse history writes; the code is still held for the sign-in
  }
}

captureFromUrl()

/**
 * An invitation code the user arrived with (`?invite=<code>` on the share-link redirect),
 * held for the SSO flow so the invitation challenge can be solved without typing it.
 */
export const pendingInvitationCode = (): string | undefined => {
  try {
    return sessionStorage.getItem(STORAGE_KEY) || undefined
  } catch {
    return undefined
  }
}

/**
 * Forgets the held code. Called once a sign-in completes and when a session ends, so a code never
 * waits in a tab for whoever signs in next.
 */
export const clearPendingInvitationCode = (): void => {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to clear if storage was never writable
  }
}
