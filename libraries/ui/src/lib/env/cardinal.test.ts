import { describe, it, expect, afterEach } from 'vitest'

import { CardinalApp, getAppFromBuild, getAppFromUrl } from './cardinal'

// The bundler replaces the identifier in a Cardinal-hosted build; here it resolves to the global
const nameBuildApp = (app: string | undefined) => {
  (globalThis as Record<string, unknown>).__CARDINAL_APP__ = app
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>).__CARDINAL_APP__
  window.history.replaceState({}, '', '/')
})

describe('getAppFromBuild', () => {
  it('reads the app the bundler named', () => {
    nameBuildApp('music')

    expect(getAppFromBuild()).toBe(CardinalApp.MUSIC)
  })

  // Self-hosted builds never define it, and neither does storybook or a test run
  it('reads nothing when the build did not name one', () => {
    expect(getAppFromBuild()).toBe(undefined)
  })

  it('ignores a value that is not a Cardinal app', () => {
    nameBuildApp('nonsense')

    expect(getAppFromBuild()).toBe(undefined)
  })
})

describe('getAppFromUrl', () => {
  it('reads the app from the path a Media Server serves it under', () => {
    window.history.replaceState({}, '', '/music/releases')

    expect(getAppFromUrl()).toBe(CardinalApp.MUSIC)
  })

  // A build Cardinal hosts sits at the root of its own domain, so the first segment is a page
  it('reads nothing from a path with no app base path', () => {
    window.history.replaceState({}, '', '/releases')

    expect(getAppFromUrl()).toBe(undefined)
  })
})
