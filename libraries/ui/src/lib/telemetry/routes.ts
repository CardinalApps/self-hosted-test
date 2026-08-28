/**
 * @file Page views report the route pattern that was matched, never the URL
 * that was visited. The allowlist is derived from the app route enums, so a
 * path that no app declares — a novel URL, a typo, a `startPage` setting
 * pointing somewhere unexpected — has no pattern to report and is dropped.
 */

import { AdminRoutes, CinemaRoutes, MusicRoutes, PhotoRoutes } from '../net/router'
import { AppBasePaths, CardinalApp } from '../env/cardinal'

const ROUTE_PATTERNS: Record<CardinalApp, readonly string[]> = {
  [CardinalApp.ADMIN]: Object.values(AdminRoutes),
  [CardinalApp.MUSIC]: Object.values(MusicRoutes),
  [CardinalApp.PHOTOS]: Object.values(PhotoRoutes),
  [CardinalApp.CINEMA]: Object.values(CinemaRoutes),
}

export const routePatternsForApp = (app: CardinalApp): readonly string[] => ROUTE_PATTERNS[app] ?? []

const segmentsOf = (path: string): string[] => path.split('/').filter(Boolean)

const isParam = (segment: string): boolean => segment.startsWith(':')

/**
 * Strips the app's own base path, but only on a segment boundary so that
 * `/musical` is not mistaken for the `/music` app.
 */
const withoutBasePath = (app: CardinalApp, pathname: string): string => {
  const base = AppBasePaths[app]

  if (base && (pathname === base || pathname.startsWith(`${base}/`))) {
    return pathname.slice(base.length)
  }

  return pathname
}

/**
 * Returns the allowlisted pattern the path matches, or null. Literal patterns
 * are matched before patterns containing a param, so `/albums` wins over the
 * photo app's root level `/:id`.
 */
export const matchRoutePattern = (app: CardinalApp, path: string): string | null => {
  const patterns = routePatternsForApp(app)

  if (!patterns.length) {
    return null
  }

  const pathname = withoutBasePath(app, path.split('?')[0].split('#')[0])
  const segments = segmentsOf(pathname)

  const match = (allowParams: boolean) => patterns.find((pattern) => {
    const patternSegments = segmentsOf(pattern)

    if (patternSegments.length !== segments.length) {
      return false
    }

    return patternSegments.every((patternSegment, i) => (
      isParam(patternSegment)
        ? allowParams
        : patternSegment === segments[i]
    ))
  })

  return match(false) ?? match(true) ?? null
}
