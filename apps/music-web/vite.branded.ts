import tailwindcss from '@tailwindcss/vite'
import type { PluginOption } from 'vite'

/*
  The branded app is built behind VITE_BRANDED. It boots through its own entries in src/branded/
  rather than a branch in main.tsx and cloud.tsx, because those entries import the legacy
  stylesheets for their side effects: the legacy `[data-theme]` rules would match the brand's
  `<html data-theme>`, and the unlayered legacy reset would beat every Tailwind utility. So neither
  build carries the other's CSS, and a build without the flag has no Tailwind at all.
*/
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
        handler: (html: string) => html.replace(/\/src\/(main|cloud)\.tsx/, '/src/branded/$1.tsx'),
      },
    },
  ]
}
