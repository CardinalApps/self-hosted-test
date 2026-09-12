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

