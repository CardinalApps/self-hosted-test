import { useRef } from 'react'
import { useSelector } from 'react-redux'
import { v4 as uuid } from 'uuid'

import { accentColorFactory } from '@cardinalapps/app-settings/src/common/accent_color'
import { asCustomThemes } from '@cardinalapps/app-settings/src/common/custom_themes'
import type { CustomTheme } from '@cardinalapps/app-settings/src/common/custom_themes'
import { resolveBaseTheme } from '@cardinalapps/app-settings/src/common/theme'
import { parseSharedTheme } from '@cardinalapps/app-settings/src/themeShare'
import type { SupportedCardinalApp, SupportedLang } from '@cardinalapps/app-settings/src/types'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import useDebouncedCallback from '../../../../hooks/useDebouncedCallback'
import { settingsActions, settingsSelectors } from '../../../../store/slices/settings'
import set from '../../../../store/slices/settings/thunks/set'
import { toastActions } from '../../../../store/slices/toast'
import type { CardinalApp } from '../../../../lib/env/cardinal'

import i18n from '../i18n'

type ThemeSettings = {
  lang: SupportedLang,
  theme: string,
  accent_color: string,
  custom_themes: unknown,
}

export const ACCENT_COLOR_VAR = '--accent-color'

export const ACCENT_COLOR_DEFAULT = accentColorFactory(
  undefined as unknown as SupportedCardinalApp,
  'en',
).defaultValue as string

export const THEME_NAME_MAX_LENGTH = 24

/*
 * How long edits settle before they are written to the Media Server. Theme settings are stored per
 * account, so every edit is a request - without this, dragging a colour would send one every time
 * the input emits.
 */
const SERVER_PERSIST_DELAY = 600

/**
 * The account's themes and every change the theme editor makes to them. Built-in themes are
 * immutable - the first override forks the active theme into a new custom theme and selects it.
 * Edits to a custom theme write into it directly; there is no save step. Each change applies to
 * the local store at once, so the app previews it live, and reaches the Media Server once the
 * edits settle.
 */
const useCustomThemes = (app: CardinalApp) => {
  const dispatch = useAppDispatch()
  const settings = useSelector(settingsSelectors.current) as unknown as ThemeSettings
  const { lang, theme, accent_color: accentColor } = settings
  const customThemes = asCustomThemes(settings.custom_themes)

  const selectedCustomTheme = customThemes.find((customTheme) => `custom:${customTheme.id}` === theme)
  const themeVars = selectedCustomTheme?.vars || {}

  const unsavedSettings = useRef<Record<string, unknown>>({})

  const persistSettings = useDebouncedCallback(() => {
    const pending = unsavedSettings.current
    unsavedSettings.current = {}

    if (Object.keys(pending).length) {
      dispatch(set({ settings: pending, app }))
    }
  }, SERVER_PERSIST_DELAY)

  /**
   * Apply a theme setting locally right away so the editor previews live, and persist it to the
   * Media Server once the edits settle. The `set` thunk only lands in the store on success, so it
   * can't drive the preview on its own.
   */
  const saveSetting = (key: string, value: unknown) => {
    dispatch(settingsActions.set({ key, value }))
    unsavedSettings.current[key] = value
    persistSettings()
  }

  // The lowest "Custom Theme N" name not yet taken by an existing theme
  const nextCustomThemeName = (): string => {
    const pattern = /^Custom Theme (\d+)$/
    const highest = customThemes.reduce((max, customTheme) => {
      const match = customTheme.name.match(pattern)
      return match ? Math.max(max, parseInt(match[1], 10)) : max
    }, 0)
    return i18n['settings.theme-editor.custom-theme-name'][lang].replace('{n}', String(highest + 1))
  }

  const addAndSelectTheme = (newTheme: CustomTheme) => {
    saveSetting('custom_themes', [...customThemes, newTheme])
    saveSetting('theme', `custom:${newTheme.id}`)
  }

  /**
   * Create a new custom theme with the given vars on the active theme's base, and select it.
   * Editing an immutable built-in theme forks it automatically, and Duplicate forks the current
   * theme verbatim.
   */
  const forkActiveTheme = (vars: Record<string, string>) => {
    addAndSelectTheme({
      id: uuid(),
      name: nextCustomThemeName(),
      // Resolved rather than copied: a fork of a theme whose base has gone stale would otherwise
      // inherit the stale value, and a base that isn't a built-in theme applies no CSS at all
      base: resolveBaseTheme(theme, customThemes),
      vars,
    })
  }

  const updateSelectedTheme = (patch: Partial<CustomTheme>) => {
    saveSetting('custom_themes', customThemes.map((customTheme) => (
      customTheme.id === selectedCustomTheme?.id ? { ...customTheme, ...patch } : customTheme
    )))
  }

  // Whether the token currently diverges from what the base theme defines
  const isOverridden = (varName: string): boolean => {
    if (varName === ACCENT_COLOR_VAR) {
      return !!accentColor && accentColor !== ACCENT_COLOR_DEFAULT
    }

    return varName in themeVars
  }

  /**
   * Deliberately bespoke instead of a SettingsPanel field: the editor owns when a selection is
   * actually applied, so it can later defer the switch if it ever needs to.
   */
  const selectTheme = (value: string) => {
    saveSetting('theme', value)
  }

  /*
   * Inputs can emit before the editor has read the base values - Select in particular normalizes
   * an empty value on mount and reports it as a change. Overriding a token with nothing is
   * meaningless, and acting on it would fork a custom theme the user never asked for.
   */
  const setOverride = (varName: string, value: string) => {
    if (!value) {
      return
    }

    if (varName === ACCENT_COLOR_VAR) {
      saveSetting('accent_color', value)
      return
    }

    if (selectedCustomTheme) {
      updateSelectedTheme({ vars: { ...selectedCustomTheme.vars, [varName]: value } })
    } else {
      forkActiveTheme({ [varName]: value })
    }
  }

  const clearOverride = (varName: string) => {
    if (varName === ACCENT_COLOR_VAR) {
      saveSetting('accent_color', ACCENT_COLOR_DEFAULT)
      return
    }

    if (!selectedCustomTheme) {
      return
    }

    const vars = { ...selectedCustomTheme.vars }
    delete vars[varName]
    updateSelectedTheme({ vars })
  }

  const duplicate = () => {
    forkActiveTheme({ ...themeVars })
  }

  const reset = () => {
    updateSelectedTheme({ vars: {} })
  }

  // Trimmed and cut to length; a name of nothing leaves the theme as it was
  const rename = (draft: string | null) => {
    const name = draft?.trim().slice(0, THEME_NAME_MAX_LENGTH)
    if (name) {
      updateSelectedTheme({ name })
    }
  }

  /**
   * Copy the selected custom theme to the clipboard as JSON, without its local id.
   */
  const copy = async () => {
    if (!selectedCustomTheme) {
      return
    }

    await navigator.clipboard.writeText(JSON.stringify({
      name: selectedCustomTheme.name,
      base: selectedCustomTheme.base,
      vars: selectedCustomTheme.vars,
    }, null, 2))

    dispatch(toastActions.addToQueue({
      type: 'success',
      title: i18n['settings.theme-editor.copied-toast'][lang],
      ttl: 3000,
    }))
  }

  /**
   * Import a theme from clipboard JSON. The payload is untrusted, so it goes through strict
   * validation against the token manifest before anything is stored.
   */
  const paste = async () => {
    let raw = ''
    try {
      raw = await navigator.clipboard.readText()
    } catch {
      // Clipboard access denied; fall through to the invalid-theme toast
    }

    const shared = parseSharedTheme(raw)
    if (!shared) {
      dispatch(toastActions.addToQueue({
        type: 'danger',
        title: i18n['settings.theme-editor.import-error-toast'][lang],
        ttl: 5000,
      }))
      return
    }

    addAndSelectTheme({
      id: uuid(),
      name: shared.name || nextCustomThemeName(),
      base: shared.base,
      vars: shared.vars,
    })

    dispatch(toastActions.addToQueue({
      type: 'success',
      title: i18n['settings.theme-editor.imported-toast'][lang],
      ttl: 3000,
    }))
  }

  // Deletes the selected custom theme and falls back to the built-in theme it was based on
  const remove = () => {
    if (!selectedCustomTheme) {
      return
    }

    saveSetting('theme', resolveBaseTheme(theme, customThemes))
    saveSetting('custom_themes', customThemes.filter((customTheme) => customTheme.id !== selectedCustomTheme.id))
  }

  return {
    lang,
    theme,
    accentColor,
    customThemes,
    selectedCustomTheme,
    themeVars,
    baseTheme: resolveBaseTheme(theme, customThemes),
    isOverridden,
    selectTheme,
    setOverride,
    clearOverride,
    duplicate,
    reset,
    rename,
    copy,
    paste,
    remove,
  }
}

export default useCustomThemes
