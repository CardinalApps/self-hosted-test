// Stand-in art for stories and tests: an SVG data URL, so nothing is fetched.
export const fakeArt = (label: string, shape: 'portrait' | 'landscape', hue = 24) => {
  const [w, h] = shape === 'portrait' ? [400, 600] : [640, 360]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 60% 55%)"/><stop offset="1" stop-color="hsl(${hue + 40} 50% 18%)"/></linearGradient></defs>`
    + `<rect width="${w}" height="${h}" fill="url(#g)"/>`
    + `<circle cx="${w * 0.7}" cy="${h * 0.35}" r="${Math.min(w, h) * 0.22}" fill="hsl(${hue + 10} 80% 80% / 0.5)"/>`
    + `<text x="24" y="${h - 32}" font-family="Georgia" font-size="${shape === 'portrait' ? 44 : 36}" fill="white">${label}</text></svg>`

  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const titles = [
  'Big Buck Bunny',
  'Sintel',
  'Tears of Steel',
  'Elephants Dream',
  'Cosmos Laundromat',
  'Spring',
  'Coffee Run',
  'Sprite Fright',
  'Charge',
  'Wing It!',
]

export const LONG_TITLE = 'The Extraordinarily Long and Winding Adventures of Professor Montgomery Featherstonehaugh'
