export enum CardinalApp {
  ADMIN = 'admin',
  MUSIC = 'music',
  PHOTOS = 'photos',
  CINEMA = 'cinema',
}

export const AppBasePaths = {
  [CardinalApp.ADMIN]: '/admin',
  [CardinalApp.MUSIC]: '/music',
  [CardinalApp.PHOTOS]: '/photos',
  [CardinalApp.CINEMA]: '/cinema',
}

export enum CardinalEnv {
  DESKTOP = 'desktop', // When running in Electron
  CLOUD = 'cloud', // When hosted by photos.cardinalapps.io
  MEDIA_SERVER = 'media_server', // When self-hosted by the user
  VANILLA = 'vanilla', // When started by create-react-app
}

/*
  Declared by the bundler for the builds Cardinal hosts, and by nothing else. The bundler replaces
  the identifier itself, `typeof` included, so this reads the value wherever one was defined and
  undefined everywhere else - a self-hosted bundle, storybook, the website, the native app.
*/
declare const __CARDINAL_APP__: string | undefined

/*
  The app this bundle was built for, which only the build knows: the entry a Cardinal-hosted build
  boots through names its app, but module scope runs before any of it. Defined for those builds
  only - a Media Server serves each app under its own path, where the URL says it.
*/
export const getAppFromBuild = (): CardinalApp | undefined => {
  const app = typeof __CARDINAL_APP__ === 'undefined' ? undefined : __CARDINAL_APP__

  return app && Object.values(CardinalApp).includes(app as CardinalApp) ? app as CardinalApp : undefined
}

/**
 * Gets the running app from its base path in the URL (see AppBasePaths). Only a Media Server serves
 * the apps under those paths, so this reads nothing on a build Cardinal hosts, in the storybook
 * sandbox, or in kiosk mode.
 */
export const getAppFromUrl = (): CardinalApp | undefined => {
  let found = undefined

  if (typeof window !== 'undefined') {
    for (const [app, basePath] of Object.entries(AppBasePaths)) {
      if (window.location.pathname.startsWith(basePath)) {
        found = app as CardinalApp
      }
    }
  }

  return found
}

