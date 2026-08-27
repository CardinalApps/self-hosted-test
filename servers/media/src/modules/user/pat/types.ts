/**
 * Marks how the local user on a request proved who they are. Absent means the
 * ordinary interactive JWT session; anything else is a headless credential and
 * some endpoints refuse those.
 */
export enum AUTH_METHOD {
  PERSONAL_ACCESS_TOKEN = 'pat',
}

export enum PAT_ERROR_CODE {
  /* Deliberately not 410: a headless client has no session to log out of, and the apps
     treat 410 as an order to wipe local state. */
  PAT_INVALID = 'pat_invalid',
  PAT_NOT_PERMITTED = 'pat_not_permitted',
}
