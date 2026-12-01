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

export const BrandedFrame = ({ children }: { children: React.ReactNode }) => {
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
