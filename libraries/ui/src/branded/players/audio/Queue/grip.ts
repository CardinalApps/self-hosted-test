import { glyph } from '../../../shell/Glyphs/glyph'

const dots = (r: number) => [92, 164].flatMap((x) => [60, 128, 196].map((y) => `M${x - r},${y}a${r},${r},0,1,0,${2 * r},0a${r},${r},0,1,0,${-2 * r},0Z`)).join('')

// Phosphor's DotsSixVertical: the handle a queue row is dragged by on a touch screen.
export const GripIcon = glyph('GripIcon', { regular: dots(12), light: dots(10) })
