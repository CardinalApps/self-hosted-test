import path from 'node:path'
import { fileURLToPath } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import type { Plugin } from "vite"

import { icons } from './vite.icons'

const here = path.dirname(fileURLToPath(import.meta.url))
const uiRoot = path.resolve(here, '../../libraries/ui')
const SELF_HOSTED_ENV = path.join(uiRoot, 'env.ts')
const CLOUD_ENV = path.join(uiRoot, 'env.cloud.ts')

/*
 * Swaps the design system's env module for the Cardinal-hosted one, which holds the Media Server
 * origin as a runtime value instead of the browser's own. Two strategies: an alias for
 * package-style imports, and a resolver for the library's own relative imports, which an
 * alias cannot see because they are matched as written rather than as resolved.
 */
const cloudEnv = (): Plugin => ({
  name: 'cardinal-cloud-env',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    // Cheap reject first: this hook is on the path of every import in the graph.
    if (!importer || (!/(^|\/)env$/.test(source) && !source.startsWith('@cardinalapps/ui'))) {
      return null
    }

    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })

    return resolved && path.resolve(resolved.id) === SELF_HOSTED_ENV ? CLOUD_ENV : null
  },
})

/*
 * Cardinal hosts this app at the root of its own domain, so it boots through CloudGate instead of
 * straight into the app. index.html is shared with the self-hosted build rather than duplicated;
 * only the entry script differs.
 */
const cloudEntry = (): Plugin => ({
  name: 'cardinal-cloud-entry',
  transformIndexHtml: {
    order: 'pre',
    handler: (html: string) => html.replace('/src/main.tsx', '/src/cloud.tsx'),
  },
})

export default defineConfig({
  plugins: [cloudEnv(), cloudEntry(), react(), tailwindcss(), icons()],
  base: '/',
  /*
    The self-hosted dev server runs beside this one. Sharing a dependency cache, each re-optimises
    it under the other, which is left serving two copies of a module (a context its own provider
    can't see).
  */
  cacheDir: 'node_modules/.vite-cloud',
  /*
    This build is served at the root of its own domain, so nothing in the URL says which app it is.
    Code that runs before the app mounts reads it from here.
  */
  define: {
    __CARDINAL_APP__: JSON.stringify('cinema'),
  },
  resolve: {
    alias: [
      { find: '@cardinalapps/ui/env', replacement: CLOUD_ENV },
    ],
  },
  build: {
    // The deploy workflow uploads exactly this directory. The self-hosted build writes to its own
    // sibling under dist/ and empties only that, so the two outputs can coexist locally.
    outDir: 'dist/cloud',
  },
})
