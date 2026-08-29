const STORAGE_KEY = 'cardinal.pending-invitation-code'

/* Captured at import time: the app shell redirects to its login screen before any component
   mounts, and the query string does not reliably survive that redirect. */
const fromUrl = typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('invite')
  : null

if (fromUrl) {
  try {
    sessionStorage.setItem(STORAGE_KEY, fromUrl)
  } catch {
    // Storage can be unavailable (private windows); arriving without the express path is fine
  }
}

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

export const clearPendingInvitationCode = (): void => {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to clear if storage was never writable
  }
}
