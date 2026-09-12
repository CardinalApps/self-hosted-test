import { getStorageKey } from './getStorageKey'

/**
 * Forgets the cached store. The JWTs live under their own keys, so this does not sign anybody out.
 */
export default function clearCachedStore(): void {
  try {
    localStorage.removeItem(getStorageKey())
  } catch (e) {
    console.error(e?.message)
  }
}
