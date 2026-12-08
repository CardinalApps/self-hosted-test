// ISO 639-2 codes as containers write them, to the BCP 47 tags HLS players match against
const TWO_LETTER: Record<string, string> = {
  ara: 'ar', bul: 'bg', chi: 'zh', zho: 'zh', cze: 'cs', ces: 'cs', dan: 'da', dut: 'nl', nld: 'nl', eng: 'en',
  fil: 'fil', fin: 'fi', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', gre: 'el', ell: 'el', heb: 'he', hin: 'hi',
  hun: 'hu', ice: 'is', isl: 'is', ind: 'id', ita: 'it', jpn: 'ja', kor: 'ko', may: 'ms', msa: 'ms', nob: 'nb',
  nor: 'no', pol: 'pl', por: 'pt', rum: 'ro', ron: 'ro', rus: 'ru', spa: 'es', swe: 'sv', tam: 'ta', tel: 'te',
  tha: 'th', tur: 'tr', ukr: 'uk', vie: 'vi',
}

export function languageTag(language?: string): string | undefined {
  if (!language) {
    return undefined
  }

  const lower = language.toLowerCase()
  return TWO_LETTER[lower] ?? lower
}

let displayNames: Intl.DisplayNames | null | undefined

// "English" for "eng"; the code itself when the runtime has no name for it
export function languageName(language?: string): string | undefined {
  const tag = languageTag(language)

  if (!tag) {
    return undefined
  }

  if (displayNames === undefined) {
    try {
      displayNames = new Intl.DisplayNames(['en'], { type: 'language' })
    } catch {
      displayNames = null
    }
  }

  try {
    return displayNames?.of(tag) ?? tag
  } catch {
    return tag
  }
}
