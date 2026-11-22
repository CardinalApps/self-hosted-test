/*
 * Cardinal's public demo Media Server. The account is the one cardinalapps.io/demo publishes, so it
 * is not a secret; it is a local account with no cloud link. The demo carries no music, so only the
 * apps listed here offer it.
 */
export const DEMO_MEDIA_SERVER = {
  origin: 'https://media-server-demo.cardinalapps.io',
  credentials: { username: 'everyone', password: 'demo' },
  apps: ['cinema', 'photos'],
} as const

export type DemoApp = typeof DEMO_MEDIA_SERVER.apps[number]

export const demoServesApp = (app: string): app is DemoApp =>
  (DEMO_MEDIA_SERVER.apps as readonly string[]).includes(app)

// Whether a request is bound for the demo, by exact origin, so a lookalike host is not the demo.
export const isDemoMediaServer = (url: string | URL | null | undefined): boolean => {
  if (!url) {
    return false
  }

  try {
    return new URL(url).origin === DEMO_MEDIA_SERVER.origin
  } catch {
    return false
  }
}
