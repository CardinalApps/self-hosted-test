export type Cue = { start: number, end: number, text: string }

const toSeconds = (time: string): number => {
  const parts = time.trim().replace(',', '.').split(':').map(Number)

  return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1]
}

// A cue's text without its markup (`<i>`, `<c.yellow>`, voice spans), as the TV draws it.
export const cueText = (text: string): string => (
  text
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim()
)

/*
  WebVTT as the Media Server sends every text subtitle, read into cues the app draws itself, as the
  TV does. A `<track>` can't be fetched across origins without the file being fetched that way too,
  and the cues have to rise with the transport.
*/
export const parseVtt = (text: string): Cue[] => {
  const cues: Cue[] = []

  text.replace(/\r/g, '').split(/\n\n+/).forEach((block) => {
    const lines = block.split('\n')
    const timing = lines.findIndex((line) => line.includes('-->'))

    if (timing < 0) {
      return
    }

    const [from, to] = lines[timing].split('-->')
    const body = cueText(lines.slice(timing + 1).join('\n'))

    if (body) {
      cues.push({ start: toSeconds(from), end: toSeconds(to.trim().split(/\s+/)[0]), text: body })
    }
  })

  return cues.sort((a, b) => a.start - b.start)
}

// The cues showing at `t`: the last to start at or before it, and the overlapping ones just before.
export const cuesAt = (cues: Cue[], t: number): Cue[] => {
  let low = 0
  let high = cues.length - 1
  let last = -1

  while (low <= high) {
    const mid = (low + high) >> 1

    if (cues[mid].start <= t) {
      last = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }

  const showing: Cue[] = []

  for (let index = last; index >= 0 && index > last - 8; index--) {
    if (cues[index].end > t) {
      showing.unshift(cues[index])
    }
  }

  return showing
}
