import React, { useLayoutEffect } from 'react'

import brandedCss from './branded.css?inline'

/*
  Branded stories are the ones titled under "Branded/". They and the legacy stories share one
  preview document, but their stylesheets cannot share it: the legacy CSS is unlayered, so its
  reset and its `[data-theme]` rules beat every Tailwind utility, and Tailwind's preflight would
  restyle the legacy stories. So a branded story switches every stylesheet Vite added off and its
  own on, and the next legacy story gets the legacy ones back.
*/
export const isBrandedStory = (title: string) => title.startsWith('Branded/')

const viteStylesheets = () => [
  ...document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style[data-vite-dev-id]'),
]

/*
  The toolbar's Mode and Glass, written to <html> as the app's `useDocumentAppearance` writes them,
  so the stories wear dark mode and glass from `appearance.css`.
*/
const useAppearance = (mode: string, glass: boolean) => {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-mode', mode)
    root.toggleAttribute('data-glass', glass)

    return () => {
      root.removeAttribute('data-mode')
      root.removeAttribute('data-glass')
    }
  }, [mode, glass])
}

export const BrandedFrame = ({ mode = 'light', glass = false, children }: { mode?: string, glass?: boolean, children: React.ReactNode }) => {
  useAppearance(mode, glass)

  useLayoutEffect(() => {
    const legacy = viteStylesheets().filter((el) => !el.disabled)
    legacy.forEach((el) => { el.disabled = true })

    const style = document.createElement('style')
    style.dataset.branded = ''
    style.textContent = brandedCss
    document.head.append(style)

    return () => {
      style.remove()
      legacy.forEach((el) => { el.disabled = false })
    }
  }, [brandedCss])

  return <>{children}</>
}
