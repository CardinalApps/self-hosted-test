import type { VideoSource } from './types'

export type CanPlayVerdict = 'probably' | 'maybe' | 'no'

const MATROSKA_MIME_TYPES = ['video/x-matroska', 'video/matroska', 'video/mkv', 'video/x-mkv']

/* Chromium decodes Matroska but answers '' to canPlayType for it, and every other engine answers
   '' because it genuinely cannot. Telling those two apart is a browser question, not a file
   question, so the sniff lives here and nowhere else. */
export const isChromium = (): boolean => {
  if (typeof navigator === 'undefined') {
    return false
  }

  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands

  if (Array.isArray(brands)) {
    return brands.some(({ brand }) => /chromium|google chrome|microsoft edge/i.test(brand))
  }

  return /Chrome|Chromium|CriOS|Edg\/|OPR\//.test(navigator.userAgent)
}

export const isMatroska = (mimeType?: string) => MATROSKA_MIME_TYPES.includes((mimeType ?? '').toLowerCase().trim())

// Asks a throwaway element, which is the only honest source of an answer
const askElement = (type: string): CanPlayVerdict | '' => {
  if (typeof document === 'undefined') {
    return ''
  }

  const element = document.createElement('video')

  if (typeof element.canPlayType !== 'function') {
    return ''
  }

  return element.canPlayType(type) as CanPlayVerdict | ''
}

/* Whether this browser can play this source without the transcoder. Pages can call it to badge a
   file before anyone presses play; the player calls it before it hands the element a src. */
export const probeCanPlay = (source: Pick<VideoSource, 'mimeType' | 'codecString'>): CanPlayVerdict => {
  const mimeType = (source.mimeType ?? '').trim()

  if (!mimeType) {
    return 'no'
  }

  const codecString = source.codecString?.trim()
  const direct = askElement(codecString ? `${mimeType}; codecs="${codecString}"` : mimeType)

  if (direct) {
    return direct
  }

  if (!isMatroska(mimeType) || !isChromium()) {
    return 'no'
  }

  if (!codecString) {
    return 'probably'
  }

  /* Chromium plays the same codecs inside Matroska that it plays inside MP4 and WebM, so asking
     about those containers is the closest thing to an answer the browser will give. */
  return askElement(`video/mp4; codecs="${codecString}"`) || askElement(`video/webm; codecs="${codecString}"`) || 'no'
}

export const canPlaySource = (source: Pick<VideoSource, 'mimeType' | 'codecString'>) => probeCanPlay(source) !== 'no'
