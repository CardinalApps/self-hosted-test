/*
  A custom theme over the brand. Custom themes hold the legacy app's CSS variable names (see
  app-settings' `themeTokens`): each one with a place in the brand is drawn by the role that has it,
  and the rest are kept in the theme, untouched, for the legacy app.
*/

// The legacy variable each brand colour role takes its value from.
export const ROLE_TOKENS: Record<string, string> = {
  '--bg-5': 'ground-low',
  '--bg-2': 'ground',
  '--bg-1': 'surface-raised',
  '--bg-3': 'surface-hover',
  '--text-color-1': 'text',
  '--text-color-2': 'text-body',
  '--text-color-3': 'text-soft',
  '--text-color-4': 'disabled',
  '--border-color-1': 'rule',
  '--border-color-focus': 'focus',
  '--input-bg': 'glass',
  '--info': 'status-info',
  '--success': 'status-good',
  '--warning': 'status-warning',
  '--danger': 'status-bad',
}

// Variables that become a setting of the app's own rather than a colour role.
export const FONT_TOKEN = '--font-family'
export const GLASS_TINT_TOKEN = '--glass-bg'
export const GLASS_BLUR_TOKEN = '--glass-blur'
export const SCROLLBAR_TOKEN = '--scrollbar-color'

// Every legacy variable the branded app draws, in the order the editor lists them.
export const HONOURED_TOKENS = [
  ...Object.keys(ROLE_TOKENS),
  FONT_TOKEN,
  GLASS_TINT_TOKEN,
  GLASS_BLUR_TOKEN,
  SCROLLBAR_TOKEN,
]

// The brand's type steps that are set in its text face, which a custom font replaces. Display type stays.
const TEXT_FACE = ['--cb-font-text', '--cb-type-body-font-family', '--cb-type-body-s-font-family', '--cb-type-label-font-family']

const FONT = /^[\w\s,'"-]+$/
const LENGTH = /^\d+(\.\d+)?px$/

const isColor = (value: string) => typeof CSS !== 'undefined' && CSS.supports('color', value)

/*
  The CSS declarations a custom theme's variables come to. Only a value of the right kind gets in
  (a colour, a font list, a length), since the values reach a stylesheet. A font that is the legacy
  default stack leaves the brand's face alone.
*/
export const themeDeclarations = (vars: Record<string, string>, defaultFont: string) => {
  const roles: string[] = []
  const root: string[] = []

  Object.entries(vars).forEach(([name, raw]) => {
    const value = typeof raw === 'string' ? raw.trim() : ''
    if (!value) {
      return
    }

    const role = ROLE_TOKENS[name]
    if (role && isColor(value)) {
      roles.push(`--cb-color-${role}: ${value};`)
    } else if (name === FONT_TOKEN && FONT.test(value) && value !== defaultFont) {
      TEXT_FACE.forEach((property) => roles.push(`${property}: ${value};`))
    } else if (name === GLASS_TINT_TOKEN && isColor(value)) {
      root.push(`--user-glass-tint: ${value};`)
    } else if (name === GLASS_BLUR_TOKEN && LENGTH.test(value)) {
      root.push(`--user-glass-blur: ${value};`)
    } else if (name === SCROLLBAR_TOKEN && isColor(value)) {
      root.push(`scrollbar-color: ${value} transparent;`)
    }
  })

  return { roles, root }
}

/*
  The stylesheet that draws a custom theme. Its selectors outrank the dark-mode block in
  appearance.css (one attribute more), and reach popups that re-declare the roles under their own
  `data-theme`. The probe the theme editor reads the theme's starting values from is left out.
*/
export const themeStylesheet = (vars: Record<string, string>, defaultFont: string) => {
  const { roles, root } = themeDeclarations(vars, defaultFont)
  const rules: string[] = []

  if (roles.length) {
    rules.push(`:root[data-custom-theme][data-mode][data-theme], :root[data-custom-theme][data-mode] [data-theme]:not([data-theme-probe]) { ${roles.join(' ')} }`)
  }
  if (root.length) {
    rules.push(`:root[data-custom-theme] { ${root.join(' ')} }`)
  }

  return rules.join('\n')
}
