import { useCallback, useLayoutEffect } from 'react'
import { useSelector } from 'react-redux'

import { ACCENT_COLOR_SLUG, accentColorFactory } from '@cardinalapps/app-settings/src/common/accent_color'
import { asCustomThemes } from '@cardinalapps/app-settings/src/common/custom_themes'
import { ENABLE_GLASS } from '@cardinalapps/app-settings/src/common/enable_glass'
import { resolveBaseTheme, THEME_SLUG } from '@cardinalapps/app-settings/src/common/theme'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { appSelectors } from '../../../store/slices/app'
import { settingsActions, settingsSelectors } from '../../../store/slices/settings'
import set from '../../../store/slices/settings/thunks/set'

import { parseHex, readableAccent } from './accent'
import type { Rgb } from './accent'

export type Mode = 'light' | 'dark'

type AppearanceSettings = {
  theme?: unknown,
  custom_themes?: unknown,
  accent_color?: unknown,
  enable_glass?: unknown,
}

// The accent the setting starts on, which is the brand's own red: while it's chosen, the brand's token stands.
const DEFAULT_ACCENT = String(accentColorFactory('music', 'en').defaultValue).toLowerCase()

/*
  How the user's appearance settings read: light or dark from `theme` (a custom theme counts as its
  base), glass from `enable_glass`, and the accent they picked, when it isn't the default.
*/
export const useAppearance = () => {
  const settings = useSelector(settingsSelectors.current) as AppearanceSettings
  const mode: Mode = resolveBaseTheme(settings.theme, asCustomThemes(settings.custom_themes))
  const glass = settings.enable_glass === true
  const picked = typeof settings.accent_color === 'string' ? settings.accent_color.toLowerCase() : ''
  const accent = picked && picked !== DEFAULT_ACCENT ? picked : null

  return { mode, glass, accent }
}

// A role's colour as the document resolves it now, in sRGB.
const resolveRole = (role: string): Rgb | null => {
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style.color = `var(--cb-color-${role})`
  document.body.append(probe)
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(probe).color)
  probe.remove()

  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null
}


/**
 * Puts the user's appearance on `<html>`, beside the brand's `data-theme`: `data-mode="light|dark"`,
 * which `appearance.css` re-points the colour roles on, `data-glass` while glass is on, and `data-accent`
 * with a picked accent, made readable on this mode's grounds. Call it once, at the app's root. Nothing reads the
 * attributes back: views style themselves from the roles and never branch on mode.
 */
export const useDocumentAppearance = () => {
  const { mode, glass, accent } = useAppearance()

  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-mode', mode)

    return () => root.removeAttribute('data-mode')
  }, [mode])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-glass', glass)

    return () => root.removeAttribute('data-glass')
  }, [glass])

  useLayoutEffect(() => {
    const root = document.documentElement
    const picked = accent ? parseHex(accent) : null
    const roles = ['ground', 'surface-raised', 'surface-hover', 'text'].map(resolveRole)
    if (!picked || roles.some((role) => !role)) {
      return undefined
    }

    const [ground, raised, hover, text] = roles as Rgb[]
    const readable = readableAccent(picked, [ground, raised, hover], text, ground)
    root.style.setProperty('--user-accent', `rgb(${readable.accent.join(' ')})`)
    root.style.setProperty('--user-on-accent', `rgb(${readable.onAccent.join(' ')})`)
    root.setAttribute('data-accent', '')

    return () => {
      root.removeAttribute('data-accent')
      root.style.removeProperty('--user-accent')
      root.style.removeProperty('--user-on-accent')
    }
  }, [accent, mode])
}

/*
  Changes the appearance settings, as the settings panel does: in the store at once, so the app
  shows it, and on the Media Server for the account.
*/
export const useSetAppearance = () => {
  const dispatch = useAppDispatch()
  const app = useSelector(appSelectors.app)

  const write = useCallback((key: string, value: unknown) => {
    dispatch(settingsActions.set({ key, value }))
    dispatch(set({ settings: { [key]: value }, app }))
  }, [dispatch, app])

  return {
    setMode: useCallback((mode: Mode) => write(THEME_SLUG, mode), [write]),
    setGlass: useCallback((on: boolean) => write(ENABLE_GLASS, on), [write]),
    setAccent: useCallback((color: string) => write(ACCENT_COLOR_SLUG, color), [write]),
  }
}
