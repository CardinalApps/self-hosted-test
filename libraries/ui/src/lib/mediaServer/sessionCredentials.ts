export type SessionCredentials = {
  username: string,
  password: string,
}

let held: SessionCredentials | null = null

/*
 * Credentials the client may sign in with again whenever the session needs renewing. Only for an
 * account whose password is public, the demo's: a server across sites from the app sets no refresh
 * cookie, so without this the session ends with its first access token.
 */
export const holdSessionCredentials = (credentials: SessionCredentials | null): void => {
  held = credentials
}

export const heldSessionCredentials = (): SessionCredentials | null => held
