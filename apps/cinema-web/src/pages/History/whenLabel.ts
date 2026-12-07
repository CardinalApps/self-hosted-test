export type When = {
  day: 'today' | 'yesterday' | 'date',
  // The day as the locale writes it: "Mon, Nov 2" this year, "Jan 20, 2025" before. Empty for today and yesterday.
  date: string,
  // "8:41 pm"
  time: string,
}

// The server's createdAt may come without its zone: it is UTC either way.
const parse = (iso: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`)

const dayOf = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

/*
  When a viewing began, in local time, as the TV labels a history row: today, yesterday, a weekday
  and date this year, or a full date before it, with the time. The TV writes am and pm in lower case.
*/
export const whenOf = (iso: string, now = new Date(), locale?: string): When | null => {
  if (!iso) {
    return null
  }

  const date = parse(iso)
  if (Number.isNaN(date.getTime())) {
    return null
  }

  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' })
    .formatToParts(date)
    .map((part) => (part.type === 'dayPeriod' ? part.value.toLowerCase() : part.value))
    .join('')
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)

  if (dayOf(date) === dayOf(now)) {
    return { day: 'today', date: '', time }
  }

  if (dayOf(date) === dayOf(yesterday)) {
    return { day: 'yesterday', date: '', time }
  }

  const format = date.getFullYear() === now.getFullYear()
    ? { weekday: 'short', month: 'short', day: 'numeric' } as const
    : { month: 'short', day: 'numeric', year: 'numeric' } as const

  return { day: 'date', date: new Intl.DateTimeFormat(locale, format).format(date), time }
}
