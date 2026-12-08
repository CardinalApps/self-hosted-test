import type { SupportedLang } from '@cardinalapps/app-settings/src/types'

import i18n from '../i18n'

// The font a theme starts with: it byte-matches the themes.css default
export const DEFAULT_FONT_STACK = "'Heebo', 'Helvetica', 'Arial', sans-serif"

// Curated font stacks, value to name; the first entry is the default
export const fontOptions = (lang: SupportedLang): Record<string, string> => ({
  [DEFAULT_FONT_STACK]: i18n['settings.theme-editor.font.default'][lang],
  "system-ui, -apple-system, 'Segoe UI', 'Roboto', sans-serif": i18n['settings.theme-editor.font.system'][lang],
  "'Helvetica Neue', 'Helvetica', 'Arial', sans-serif": i18n['settings.theme-editor.font.humanist'][lang],
  "'Georgia', 'Times New Roman', serif": i18n['settings.theme-editor.font.serif'][lang],
  "ui-monospace, 'Menlo', 'Consolas', monospace": i18n['settings.theme-editor.font.mono'][lang],
})
