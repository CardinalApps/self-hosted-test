import tailwindcss from '@tailwindcss/vite'
import type { PluginOption } from 'vite'

/*
  The branded app is built behind VITE_BRANDED. It boots through its own entries in src/branded/
  rather than a branch in main.tsx and cloud.tsx, because those entries import the legacy
  stylesheets for their side effects: the legacy `[data-theme]` rules would match the brand's
  `<html data-theme>`, and the unlayered legacy reset would beat every Tailwind utility. So neither
  build carries the other's CSS, and a build without the flag has no Tailwind at all.
*/
/*
  The branded build's first paint in the listener's mode, injected into its index.html only. Before
  the app's script has run there is nothing on screen but <html>, so a dark-mode listener would see a
  white page until React draws. This reads the mode from the store the app cached in localStorage
  (the key is store/utils/getStorageKey's; the theme setting is `light`, `dark` or `custom:<id>`,
  whose custom theme names its base), puts it on <html> as `data-mode` (which appearance.css keys the
  dark roles on), and colours the page and the browser's chrome with that mode's ground. The app
  takes over from the settings when it starts (useDocumentAppearance).
*/
const firstPaint = `(function () {
  var ground = { light: '#ffffff', dark: '#141312' }
  var mode = 'light'
  try {
    var key = location.pathname.indexOf('/music') === 0 ? '@cardinalapps/music' : '@cardinalapps/webapp'
    var cached = JSON.parse(localStorage.getItem(key) || 'null') || {}
    var current = ((cached.state || cached).settings || {}).current || {}
    var theme = current.theme
    var themes = Array.isArray(current.custom_themes) ? current.custom_themes : []
    for (var i = 0; i < themes.length; i++) {
      if (themes[i] && 'custom:' + themes[i].id === theme) {
        theme = themes[i].base
      }
    }
    mode = theme === 'dark' ? 'dark' : 'light'
  } catch (e) {}
  var root = document.documentElement
  root.setAttribute('data-mode', mode)
  root.style.colorScheme = mode
  root.style.backgroundColor = ground[mode]
  document.querySelector('meta[name="theme-color"]').setAttribute('content', ground[mode])
})()`

export const branded = (): PluginOption[] => {
  if (!process.env.VITE_BRANDED) {
    return []
  }

  return [
    tailwindcss(),
    {
      name: 'cardinal-branded-entry',
      transformIndexHtml: {
        order: 'pre',
        handler: (html: string) => ({
          html: html.replace(/\/src\/(main|cloud)\.tsx/, '/src/branded/$1.tsx'),
          tags: [{ tag: 'script', children: firstPaint, injectTo: 'head' }],
        }),
      },
    },
  ]
}
