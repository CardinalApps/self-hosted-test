/**
 * The brands an app can wear. Each is a theme id of @cardinalapps/branding: the branded shell
 * writes the app's brand to `<html data-theme>`, and no component ever reads it.
 */
export const BRANDS = ['haus', 'theater'] as const

export type Brand = typeof BRANDS[number]

/**
 * An app wears one brand, or offers its user a choice of several and starts on a default.
 */
export type AppBrand =
  | { fixed: Brand }
  | { choice: readonly Brand[], default: Brand }

export const APP_BRANDS = {
  cinema: { fixed: 'theater' },
  music: { fixed: 'haus' },
  photos: { fixed: 'haus' },
  admin: { fixed: 'haus' },
  account: { choice: ['haus', 'theater'], default: 'haus' },
} as const satisfies Record<string, AppBrand>

export type BrandedApp = keyof typeof APP_BRANDS

/**
 * The brand an app wears. A choice the app does not offer, or no choice, gives its default.
 */
export const appBrand = (app: BrandedApp, chosen?: string | null): Brand => {
  const brand: AppBrand = APP_BRANDS[app]

  if ('fixed' in brand) {
    return brand.fixed
  }

  return brand.choice.find((offered) => offered === chosen) ?? brand.default
}
