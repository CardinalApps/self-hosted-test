import { sampleImageColors } from './sampleImageColors'

// The marks are authored to fill their box, so a rasterizer has to be told a real pixel size
const RASTER_SIZE = 64

/**
 * Dominant colors of an inline SVG, by the same clustering `sampleImageColors` does to a bitmap.
 *
 * Cardinal's brand marks are JSX rather than files, so there is no URL to hand the sampler — the
 * node is serialized into a data URL instead. The canvas will read that back because the marks are
 * self-contained paths: nothing external is pulled in, so nothing taints it.
 *
 * Resolves to an empty array wherever this cannot be done, which is anywhere without a real canvas.
 */
export function sampleSvgColors(svg: SVGElement, numColors: number): Promise<string[]> {
  let markup: string

  try {
    const clone = svg.cloneNode(true) as SVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(RASTER_SIZE))
    clone.setAttribute('height', String(RASTER_SIZE))
    markup = new XMLSerializer().serializeToString(clone)
  } catch {
    return Promise.resolve([])
  }

  return sampleImageColors(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`, numColors)
}
