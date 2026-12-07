import type { StringVars } from '@cardinalapps/ui/src/hooks/useStrings'

type Words = (key: 'language.unknown' | 'track.forced' | 'track.sdh' | 'audio.mono' | 'audio.stereo' | 'chapter.numbered', vars?: StringVars) => string

// ISO 639-2/B codes, which containers often carry, as the 639-2/T ones Intl knows.
const BIBLIOGRAPHIC: Record<string, string> = {
  fre: 'fra', ger: 'deu', chi: 'zho', dut: 'nld', rum: 'ron', ice: 'isl', may: 'msa', cze: 'ces', gre: 'ell',
  arm: 'hye', baq: 'eus', bur: 'mya', geo: 'kat', mac: 'mkd', mao: 'mri', per: 'fas', slo: 'slk', tib: 'bod', wel: 'cym', alb: 'sqi',
}

const names = (() => {
  try {
    return new Intl.DisplayNames(undefined, { type: 'language', fallback: 'none' })
  } catch {
    return null
  }
})()

// "English" for `en` or `eng`; "Unknown language" when the file doesn't say.
export const languageName = (t: Words, code?: string | null): string => {
  const raw = code?.trim().toLowerCase()

  if (!raw || raw === 'und' || raw === 'mis' || raw === 'zxx') {
    return t('language.unknown')
  }

  const normal = BIBLIOGRAPHIC[raw] ?? raw

  try {
    return names?.of(normal) ?? raw.toUpperCase()
  } catch {
    return raw.toUpperCase()
  }
}

const CODECS: Record<string, string> = {
  aac: 'AAC', ac3: 'Dolby Digital', eac3: 'Dolby Digital Plus', dts: 'DTS', truehd: 'Dolby TrueHD', mp3: 'MP3', mp2: 'MP2',
  flac: 'FLAC', opus: 'Opus', vorbis: 'Vorbis', alac: 'ALAC',
}

// "Dolby Digital 5.1", "AAC stereo", "Opus stereo".
export const audioLabel = (t: Words, stream: { codec?: string, channels?: number }): string => {
  const codec = (stream.codec ?? '').toLowerCase()
  const name = CODECS[codec] ?? (codec.startsWith('pcm') ? 'PCM' : codec.toUpperCase())
  const channels = stream.channels

  if (!channels) {
    return name
  }

  const layout = channels === 1 ? t('audio.mono') : channels === 2 ? t('audio.stereo') : `${channels - 1}.1`

  return `${name} ${layout}`
}

// "English (forced) (SDH)".
export const trackLabel = (t: Words, track: { language?: string | null, isForced?: boolean, isHearingImpaired?: boolean }): string => (
  `${languageName(t, track.language)}${track.isForced ? ` ${t('track.forced')}` : ''}${track.isHearingImpaired ? ` ${t('track.sdh')}` : ''}`
)

// A chapter's title, or "Chapter n" when it has none or the title is only a timestamp.
export const chapterLabel = (t: Words, title: string | null | undefined, n: number): string => (
  !title || /^\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(title.trim()) ? t('chapter.numbered', { n }) : title
)

export const IMAGE_SUBTITLES: Record<string, string> = {
  hdmv_pgs_subtitle: 'PGS', pgssub: 'PGS', dvd_subtitle: 'VobSub', dvdsub: 'VobSub', dvb_subtitle: 'DVB', dvbsub: 'DVB',
}

export type { Words as LabelWords }
