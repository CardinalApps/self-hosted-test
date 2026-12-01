import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

import { branded } from './vite.branded'

export default defineConfig({
  plugins: [react(), branded()],
  base: '/cinema',
  build: {
    outDir: 'dist/cinema',
  },
})
