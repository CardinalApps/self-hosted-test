import { describe, expect, it } from 'vitest'

import { CardinalApp } from '../env/cardinal'
import {
  APP_ICON_COLOR_COUNT,
  APP_ICON_PALETTES,
  APP_ICON_SAMPLE_COUNT,
  appIconPalette,
  pickChromatic,
} from './appIconPalette'

describe('appIconPalette', () => {
  it('covers every app', () => {
    for (const app of Object.values(CardinalApp)) {
      expect(APP_ICON_PALETTES[app]).toBeDefined()
    }
  })

  it('gives each app enough colors to fill the gradient', () => {
    for (const app of Object.values(CardinalApp)) {
      expect(appIconPalette(app).length).toBeGreaterThanOrEqual(APP_ICON_COLOR_COUNT)
    }
  })

  it('holds parseable hex colors', () => {
    for (const app of Object.values(CardinalApp)) {
      for (const color of appIconPalette(app)) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/)
      }
    }
  })

  it('gives each app its own palette, so the backgrounds are distinguishable', () => {
    const joined = Object.values(CardinalApp).map((app) => appIconPalette(app).join())
    expect(new Set(joined).size).toBe(joined.length)
  })

  it('falls back for an app with no palette of its own', () => {
    expect(appIconPalette('nonesuch' as CardinalApp)).toEqual(APP_ICON_PALETTES[CardinalApp.MUSIC])
  })

  it('hands back a stable reference, so it can be an effect dependency', () => {
    expect(appIconPalette(CardinalApp.MUSIC)).toBe(appIconPalette(CardinalApp.MUSIC))
  })

  it('over-collects, since most of a sample gets thrown away', () => {
    expect(APP_ICON_SAMPLE_COUNT).toBeGreaterThan(APP_ICON_COLOR_COUNT)
  })
})

describe('pickChromatic', () => {
  const fallback = APP_ICON_PALETTES[CardinalApp.MUSIC]

  it('drops the white plate and the near-black outlines the marks are drawn with', () => {
    const sampled = ['#ffffff', '#fdfaff', '#0a0a0a', '#a145f1', '#767676', '#24c5ff']
    expect(pickChromatic(sampled, 3, fallback)).toEqual(['#a145f1', '#24c5ff', fallback[0]])
  })

  it('tops up from the fallback when the mark yields nothing usable', () => {
    expect(pickChromatic(['#ffffff', '#eeeeee'], 3, fallback)).toEqual(fallback)
  })

  it('keeps the sampled colors when there are enough of them', () => {
    const sampled = ['#a145f1', '#24c5ff', '#db525e', '#91cee9']
    expect(pickChromatic(sampled, 3, fallback)).toEqual(['#a145f1', '#24c5ff', '#db525e'])
  })

  it('ignores colors it cannot parse', () => {
    expect(pickChromatic(['rgb(1,2,3)', '#a145f1'], 2, fallback)).toEqual(['#a145f1', fallback[0]])
  })

  it('always returns exactly the count asked for', () => {
    expect(pickChromatic([], APP_ICON_COLOR_COUNT, fallback)).toHaveLength(APP_ICON_COLOR_COUNT)
  })
})
