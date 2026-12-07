import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import type { HtmlTagDescriptor, Plugin } from 'vite'

/*
  Cinema's favicons, app icons and web manifest, from the brand's vendored set
  (@cardinalapps/branding/logos/cinema). Nothing is copied into the app: the build emits the files,
  and the dev server serves them from the package. The manifest's icons are relative to it and its
  start_url and scope are the build's base, so one set works at /cinema on a Media Server and at the
  root of the Cardinal-hosted domain.
*/

const require = createRequire(import.meta.url)
const BRANDING = path.dirname(require.resolve('@cardinalapps/branding/package.json'))
const ICONS = path.join(BRANDING, 'logos/cinema')

const NAME = 'Cardinal Cinema'
const SHORT_NAME = 'Cinema'

// Theater's ground, from the brand's tokens: the colour the app opens on.
const theaterGround = (): string => {
  const tokens = readFileSync(path.join(BRANDING, 'tokens.css'), 'utf8')
  const theater = tokens.match(/\[data-theme="theater"\]\s*\{([^}]*)\}/)?.[1]
  const rgb = theater?.match(/--cb-color-ground:\s*rgb\(([\d.]+)%\s+([\d.]+)%\s+([\d.]+)%\)/)
  if (!rgb) {
    throw new Error('The brand\'s tokens.css no longer gives Theater\'s --cb-color-ground as rgb(r% g% b%)')
  }

  return `#${rgb.slice(1, 4).map((pct) => Math.round(Number(pct) * 2.55).toString(16).padStart(2, '0')).join('')}`
}

type Icon = { file: string, type: string }

const ICON_FILES: Record<string, Icon> = {
  ico: { file: 'favicon.ico', type: 'image/x-icon' },
  svg: { file: 'icon.svg', type: 'image/svg+xml' },
  png16: { file: 'favicon-16.png', type: 'image/png' },
  png32: { file: 'favicon-32.png', type: 'image/png' },
  png48: { file: 'favicon-48.png', type: 'image/png' },
  apple: { file: 'apple-touch-icon.png', type: 'image/png' },
  icon192: { file: 'icon-192.png', type: 'image/png' },
  icon512: { file: 'icon-512.png', type: 'image/png' },
  maskable: { file: 'icon-512-maskable.png', type: 'image/png' },
}

// Where each file is served, relative to the base. favicon.ico keeps its conventional name at the root.
const servedAs = (key: string, source: Buffer): string => {
  if (key === 'ico') {
    return 'favicon.ico'
  }
  const { name, ext } = path.parse(ICON_FILES[key].file)

  return `assets/${name}-${createHash('sha256').update(source).digest('hex').slice(0, 8)}${ext}`
}

const MANIFEST = 'manifest.webmanifest'

export const icons = (): Plugin => {
  const ground = theaterGround()
  const sources = Object.fromEntries(Object.keys(ICON_FILES).map((key) => [key, readFileSync(path.join(ICONS, ICON_FILES[key].file))]))
  const served = Object.fromEntries(Object.keys(ICON_FILES).map((key) => [key, servedAs(key, sources[key])]))
  let base = '/'
  let building = false

  const manifest = () => JSON.stringify({
    name: NAME,
    short_name: SHORT_NAME,
    start_url: base,
    scope: base,
    display: 'standalone',
    background_color: ground,
    theme_color: ground,
    icons: [
      { src: served.icon192, sizes: '192x192', type: 'image/png' },
      { src: served.icon512, sizes: '512x512', type: 'image/png' },
      { src: served.maskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2)

  const link = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'link', attrs, injectTo: 'head' })

  return {
    name: 'cardinal-cinema-icons',
    configResolved(config) {
      base = config.base
      building = config.command === 'build'
    },
    buildStart() {
      if (!building) {
        return
      }
      for (const key of Object.keys(ICON_FILES)) {
        this.emitFile({ type: 'asset', fileName: served[key], source: sources[key] })
      }
      this.emitFile({ type: 'asset', fileName: MANIFEST, source: manifest() })
    },
    configureServer(server) {
      const byPath = new Map<string, { type: string, body: () => Buffer | string }>([
        ...Object.keys(ICON_FILES).map((key) => [served[key], { type: ICON_FILES[key].type, body: () => sources[key] }] as const),
        [MANIFEST, { type: 'application/manifest+json', body: manifest }],
      ])
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0]
        const relative = pathname.startsWith(base) ? pathname.slice(base.length) : pathname.replace(/^\//, '')
        const file = byPath.get(relative)
        if (!file) {
          next()

          return
        }
        res.setHeader('Content-Type', file.type)
        res.end(file.body())
      })
    },
    transformIndexHtml: () => [
      link({ rel: 'icon', href: `${base}${served.ico}`, sizes: '32x32' }),
      link({ rel: 'icon', href: `${base}${served.svg}`, type: 'image/svg+xml' }),
      link({ rel: 'icon', href: `${base}${served.png48}`, type: 'image/png', sizes: '48x48' }),
      link({ rel: 'icon', href: `${base}${served.png32}`, type: 'image/png', sizes: '32x32' }),
      link({ rel: 'icon', href: `${base}${served.png16}`, type: 'image/png', sizes: '16x16' }),
      link({ rel: 'apple-touch-icon', href: `${base}${served.apple}`, sizes: '180x180' }),
      link({ rel: 'manifest', href: `${base}${MANIFEST}` }),
      { tag: 'meta', attrs: { name: 'theme-color', content: ground }, injectTo: 'head' },
    ],
  }
}
