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

import { DEFAULT_FONT_STACK } from '../../../components/features/SettingsPanel/ThemeEditor/fontOptions'

import { parseHex, readableAccent } from './accent'
import type { Rgb } from './accent'
import { themeStylesheet } from './customTheme'

export type Mode = 'light' | 'dark'

type AppearanceSettings = {
  theme?: unknown,
  custom_themes?: unknown,
  accent_color?: unknown,
  enable_glass?: unknown,
}

// The accent the setting starts on, which is the brand's own red: while it's chosen, the brand's token stands.
const DEFAULT_ACCENT = String(accentColorFactory('music', 'en').defaultValue).toLowerCase()

const NO_VARS: Record<string, string> = {}

/*
  How the user's appearance settings read: the `theme` setting, light or dark from it (a custom
  theme counts as its base), the chosen custom theme's variables, glass from `enable_glass`, and
  the accent they picked, when it isn't the default.
*/
export const useAppearance = () => {
  const settings = useSelector(settingsSelectors.current) as AppearanceSettings
  const customThemes = asCustomThemes(settings.custom_themes)
  const theme = typeof settings.theme === 'string' ? settings.theme : ''
  const mode: Mode = resolveBaseTheme(settings.theme, customThemes)
  const custom = customThemes.find((customTheme) => `custom:${customTheme.id}` === theme)
  const glass = settings.enable_glass === true
  const picked = typeof settings.accent_color === 'string' ? settings.accent_color.toLowerCase() : ''
  const accent = picked && picked !== DEFAULT_ACCENT ? picked : null

  return { theme, mode, customVars: custom?.vars ?? NO_VARS, glass, accent }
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
 * which `appearance.css` re-points the colour roles on, `data-glass` while glass is on, `data-accent`
 * with a picked accent, made readable on this mode's grounds, and `data-custom-theme` with a stylesheet
 * of the chosen custom theme's roles (see `customTheme.ts`). Call it once, at the app's root. Nothing
 * reads the attributes back: views style themselves from the roles and never branch on mode.
 */
export const useDocumentAppearance = () => {
  const { mode, customVars, glass, accent } = useAppearance()
  const customSheet = themeStylesheet(customVars, DEFAULT_FONT_STACK)

  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-mode', mode)
    // What the page's first-paint script put on <html> until the app drew (see the app's vite.branded.ts).
    root.style.removeProperty('background-color')
    root.style.removeProperty('color-scheme')

    return () => root.removeAttribute('data-mode')
  }, [mode])

  // The browser's chrome (a phone's status bar, a tab strip) in this mode's ground.
  useLayoutEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    const ground = meta && resolveRole('ground')
    if (ground) {
      meta.setAttribute('content', `rgb(${ground.join(' ')})`)
    }
  }, [mode, customSheet])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-glass', glass)

    return () => root.removeAttribute('data-glass')
  }, [glass])

  useLayoutEffect(() => {
    if (!customSheet) {
      return undefined
    }

    const root = document.documentElement
    const sheet = document.createElement('style')
    sheet.dataset.customTheme = ''
    sheet.textContent = customSheet
    document.head.append(sheet)
    root.setAttribute('data-custom-theme', '')

    return () => {
      root.removeAttribute('data-custom-theme')
      sheet.remove()
    }
  }, [customSheet])

  useLayoutEffect(() => {
    const root = document.documentElement
    const picked = accent ? parseHex(accent) : null
    if (!picked) {
      return undefined
    }

    const clear = () => {
      root.removeAttribute('data-accent')
      root.style.removeProperty('--user-accent')
      root.style.removeProperty('--user-on-accent')
    }

    const apply = () => {
      clear()
      const roles = ['ground', 'surface-raised', 'surface-hover', 'text'].map(resolveRole)
      if (roles.some((role) => !role)) {
        return
      }
      const [ground, raised, hover, text] = roles as Rgb[]
      const readable = readableAccent(picked, [ground, raised, hover], text, ground)
      root.style.setProperty('--user-accent', `rgb(${readable.accent.join(' ')})`)
      root.style.setProperty('--user-on-accent', `rgb(${readable.onAccent.join(' ')})`)
      root.setAttribute('data-accent', '')
    }

    apply()
    // The brand provider puts its `data-theme` on <html> after this first runs, and the roles only resolve under it.
    const brand = new MutationObserver(apply)
    brand.observe(root, { attributes: true, attributeFilter: ['data-theme'] })

    return () => {
      brand.disconnect()
      clear()
    }
  }, [accent, mode, customSheet])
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
    // A built-in theme by name or a custom theme as `custom:<id>`.
    setTheme: useCallback((theme: string) => write(THEME_SLUG, theme), [write]),
    setGlass: useCallback((on: boolean) => write(ENABLE_GLASS, on), [write]),
    setAccent: useCallback((color: string) => write(ACCENT_COLOR_SLUG, color), [write]),
  }
}
