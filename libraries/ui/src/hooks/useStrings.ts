import { useMemo } from 'react'
import { useSelector } from 'react-redux'

import { settingsSelectors } from '../store/slices/settings'
import type { Languages, StringList } from '../types/i18n'

export type StringVars = Record<string, string | number>

/*
 * A string list bound to a language. `t` takes the keys the list actually declares, so a typo or a
 * renamed key is a compile error rather than a crash; `t.dynamic` takes a key composed at runtime,
 * where nothing can be proven at build time and a fallback is therefore mandatory.
 */
export type Strings<T extends StringList> = {
  (key: keyof T & string, vars?: StringVars): string,
  dynamic: (key: string, fallback: string, vars?: StringVars) => string,
}

/* Missing keys are reported once each. A component re-rendering on every frame would otherwise
   flood the console, and the first report is the one that says anything new. */
const reported = new Set<string>()

// Fills `{name}` placeholders, the convention every string in the repo already uses
const interpolate = (value: string, vars?: StringVars) => (
  vars
    ? Object.entries(vars).reduce((out, [name, v]) => out.replaceAll(`{${name}}`, String(v)), value)
    : value
)

/*
 * Reads one string, degrading instead of throwing. A missing key is a bug, but a bug that renders
 * its own key is a cosmetic one, where `list[key][lang]` on a missing key takes down everything
 * below the nearest error boundary - in practice the whole app, since the boundary is at the root.
 */
export function readString(list: StringList, key: string, lang: string, fallback?: string, vars?: StringVars): string {
  const value = list[key]?.[lang as Languages] ?? list[key]?.en

  if (value === undefined) {
    /* Reported in every build, not just development: the string is already visibly broken on screen,
       and the console line is what turns a user's screenshot into something actionable. */
    if (!reported.has(key)) {
      reported.add(key)
      console.error(`[i18n] missing string: ${key}`)
    }

    return fallback ?? key
  }

  return interpolate(value, vars)
}

// Binds a string list to the language the user is reading in
export function useStrings<T extends StringList>(list: T): Strings<T> {
  const { lang } = useSelector(settingsSelectors.current)

  return useMemo(() => {
    const t = (key: keyof T & string, vars?: StringVars) => readString(list, key, lang, undefined, vars)

    t.dynamic = (key: string, fallback: string, vars?: StringVars) => readString(list, key, lang, fallback, vars)

    return t
  }, [list, lang])
}

export default useStrings
