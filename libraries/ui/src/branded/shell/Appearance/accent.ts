// WCAG 2 contrast arithmetic for the accent the user picks, on whatever ground the brand is showing.

export type Rgb = [number, number, number]

const channel = (value: number) => {
  const c = value / 255

  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export const luminance = ([r, g, b]: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

export const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)

  return (hi + 0.05) / (lo + 0.05)
}

export const mix = (from: Rgb, to: Rgb, amount: number): Rgb =>
  from.map((value, i) => Math.round(value + (to[i] - value) * amount)) as Rgb

export const parseHex = (hex: string): Rgb | null => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) {
    return null
  }
  const n = parseInt(match[1], 16)

  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const toCss = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`

// Text at body size needs 4.5:1 (WCAG 2.2 AA, 1.4.3).
export const AA = 4.5

/*
  The user's accent, moved toward the brand's text colour just far enough that it reads as text on
  each of the grounds it sits on (the page, raised surfaces, a hovered row), and the ink that reads
  on it as a fill: the ground or the text colour, whichever stands out more. An accent that already
  reads is left exactly as picked.
*/
export const readableAccent = (accent: Rgb, grounds: Rgb[], text: Rgb, ground: Rgb) => {
  let color = accent
  for (let step = 1; step <= 20 && grounds.some((g) => contrast(color, g) < AA); step += 1) {
    color = mix(accent, text, step / 20)
  }
  const on = contrast(ground, color) >= contrast(text, color) ? ground : text

  return { accent: color, onAccent: on }
}
