import {
  describe,
  test,
  expect,
} from '@jest/globals'

import { APP_BRANDS, AppBrand, BRANDS, BrandedApp, appBrand } from '../src/brands'

describe('appBrand', () => {
  test.each([
    ['cinema', 'theater'],
    ['music', 'haus'],
    ['photos', 'haus'],
    ['admin', 'haus'],
    ['account', 'haus'],
  ] as [BrandedApp, string][])('%s wears %s by default', (app, brand) => {
    expect(appBrand(app)).toBe(brand)
  })

  test('a fixed brand ignores any choice', () => {
    expect(appBrand('cinema', 'haus')).toBe('theater')
  })

  test('a choice the app offers is worn', () => {
    expect(appBrand('account', 'theater')).toBe('theater')
  })

  test('a choice the app does not offer gives its default', () => {
    expect(appBrand('account', 'neon')).toBe('haus')
    expect(appBrand('account', null)).toBe('haus')
  })
})

describe('APP_BRANDS', () => {
  test.each(Object.entries(APP_BRANDS) as [string, AppBrand][])('%s offers only known brands', (_, brand) => {
    const offered = 'fixed' in brand ? [brand.fixed] : [...brand.choice, brand.default]

    expect(offered.every((id) => (BRANDS as readonly string[]).includes(id))).toBe(true)
  })

  test.each(Object.entries(APP_BRANDS) as [string, AppBrand][])('%s defaults to a brand it offers', (_, brand) => {
    if (!('fixed' in brand)) {
      expect(brand.choice).toContain(brand.default)
    }
  })
})
