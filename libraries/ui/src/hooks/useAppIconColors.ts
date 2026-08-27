import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

import { sampleImageColors } from '../lib/color/sampleImageColors'
import { sampleSvgColors } from '../lib/color/sampleSvgColors'
import {
  APP_ICON_COLOR_COUNT,
  APP_ICON_SAMPLE_COUNT,
  appIconPalette,
  pickChromatic,
} from '../lib/color/appIconPalette'
import type { CardinalApp } from '../lib/env/cardinal'

/**
 * The dominant colors of an app's icon, for tinting chrome that has to look like the app before the
 * app itself is up.
 *
 * The icon sampled is the brand mark drawn inside `iconRef` — the only artwork that actually differs
 * between the apps, since all four ship the same birb as their favicon. It starts on the app's
 * static palette and swaps in the sampled colors once the mark has been read; where it cannot be
 * read — no canvas, no DOM, a browser that refuses the pixels — the static palette is what stays on
 * screen, so there is never a moment without colors.
 *
 * @param iconSrc Samples this image instead of the mark in `iconRef`. For a caller that has a real
 *                per-app raster icon to point at; nothing in Cardinal does yet.
 */
export function useAppIconColors(
  app: CardinalApp,
  iconRef: RefObject<HTMLElement | null>,
  iconSrc?: string,
): string[] {
  const fallback = appIconPalette(app)
  const [colors, setColors] = useState<string[]>(fallback)

  useEffect(() => {
    setColors(fallback)

    let stale = false

    const svg = iconRef.current?.querySelector('svg')
    const sample = iconSrc
      ? sampleImageColors(iconSrc, APP_ICON_SAMPLE_COUNT)
      : svg
        ? sampleSvgColors(svg, APP_ICON_SAMPLE_COUNT)
        : Promise.resolve<string[]>([])

    sample.then((sampled) => {
      if (!stale && sampled.length) {
        setColors(pickChromatic(sampled, APP_ICON_COLOR_COUNT, fallback))
      }
    })

    return () => {
      stale = true
    }
  }, [app, iconSrc, iconRef, fallback])

  return colors
}

export default useAppIconColors
