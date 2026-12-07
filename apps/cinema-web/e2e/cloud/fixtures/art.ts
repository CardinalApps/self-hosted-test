/*
  Stand-in artwork: an SVG per owner and kind, so screenshots show real-looking art without shipping
  images. Posters are 2:3, backdrops and stills 16:9. The colours are the Fire TV's title-card
  palettes (firetv-spec §0.1), picked by the same hash, so each owner keeps its colour across runs.
*/

const PALETTES: [string, string][] = [
  ['#4A1D16', '#140806'],
  ['#4A2E10', '#150C04'],
  ['#1D3138', '#070D10'],
  ['#3A1F38', '#100810'],
  ['#2B3518', '#0B0E06'],
  ['#1F2747', '#080A14'],
]

export const paletteIndex = (text: string) => {
  let hash = 0
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0
  return Math.abs(hash) % PALETTES.length
}

const escape = (text: string) => text.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`)

export const artworkSvg = (ownerId: string, kind: string, label: string) => {
  const portrait = kind === 'poster'
  const [width, height] = portrait ? [400, 600] : [640, 360]
  const [top, bottom] = PALETTES[paletteIndex(ownerId)]

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <circle cx="${width * 0.78}" cy="${height * 0.22}" r="${Math.min(width, height) * 0.28}" fill="#FFB04A" fill-opacity="0.18"/>
  <text x="${width * 0.08}" y="${height * 0.9}" fill="#FFF3DF" fill-opacity="0.7" font-family="serif" font-size="${portrait ? 34 : 28}">${escape(label)}</text>
</svg>`
}
