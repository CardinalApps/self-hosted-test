import tailwindcss from '@tailwindcss/vite'
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

import { icons } from './vite.icons'

export default defineConfig({
  plugins: [react(), tailwindcss(), icons()],
  base: '/cinema',
  // The Media Server the dev build talks to, when it is not the developer's own on :3080 (libraries/ui/env.ts)
  define: process.env.CARDINAL_MEDIA_SERVER_ORIGIN
    ? { __CARDINAL_DEV_MEDIA_SERVER__: JSON.stringify(process.env.CARDINAL_MEDIA_SERVER_ORIGIN) }
    : {},
  build: {
    outDir: 'dist/cinema',
  },
})
