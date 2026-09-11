// Origin of the portal URL the auth server sent the popup to; null when it is not an absolute URL.
export const getPortalOrigin = (interactiveLoginUrl: string): string | null => {
  try {
    return new URL(interactiveLoginUrl).origin
  } catch {
    return null
  }
}

/*
  The origin popup messages are checked against and posted to. An explicit prop wins, then the portal
  the auth server actually opened (its host follows the page's site), then the compile-time portal
  until the server has answered.
*/
export const resolveSSOOrigin = (
  ssoUrl: string | undefined,
  portalOrigin: string | null,
  fallback: string,
): string => {
  return ssoUrl ?? portalOrigin ?? fallback
}
