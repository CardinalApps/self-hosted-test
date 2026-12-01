import { useLayoutEffect, type ReactNode } from 'react'

import type { Brand } from '@cardinalapps/products/src/brands'

type BrandProviderProps = {
  brand: Brand,
  children?: ReactNode,
}

/**
 * Puts the document in a brand by writing it to `<html data-theme>`. It goes on `<html>` because
 * Base UI portals render into `body`, outside any wrapper. Nothing is provided to read: a component
 * styles itself from the brand's tokens and never asks which brand it is in.
 */
export const BrandProvider = ({ brand, children }: BrandProviderProps) => {
  useLayoutEffect(() => {
    const root = document.documentElement
    const previous = root.getAttribute('data-theme')

    root.setAttribute('data-theme', brand)

    return () => {
      if (previous === null) {
        root.removeAttribute('data-theme')
      } else {
        root.setAttribute('data-theme', previous)
      }
    }
  }, [brand])

  return children
}
