import ms from 'ms'
import formatDistanceToNowStrict from 'date-fns/formatDistanceToNowStrict'

import i18n from './i18n'

export type TimeAgoMode = 'activity' | 'exact'

/*
 * Returns a string like "1 minute ago" or "4 hours ago". In 'activity' mode the last minute collapses into a presence
 * label, which suits "is this person around right now" but lies about finished events; 'exact' always reports the
 * real distance.
 */
export const formatTimeAgo = (timeString, lang = 'en', mode: TimeAgoMode = 'activity') => {
  const date = new Date(timeString)
  const msAgo = Date.now() - date.getTime()

  if (mode === 'activity' && msAgo < ms('1 minute')) {
    return i18n['time.less-than-a-minute-ago'][lang]
  } else {
    return `${formatDistanceToNowStrict(date)} ${i18n['time.ago'][lang]}`
  }
}

export const formatTimeUntil = (timeString) => {
  return formatDistanceToNowStrict(new Date(timeString))
}

export const secondsToMMSS = (seconds) => {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${h ? h.toString().padStart(2, '0') : ''}${m ? m.toString().padStart(2, '0') : '00'}:${s ? s.toString().padStart(2, '0') : '00'}`
}

export const formatDate = (date: string) => {
  return new Date(date).toLocaleString()
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/*
 * The day only, with no time of day — for metadata lines where the hour is noise. Unparseable input returns an empty
 * string so that callers can render nothing rather than "Invalid Date".
 *
 * A bare `YYYY-MM-DD` is parsed as local midnight rather than UTC midnight. `new Date()` reads it as UTC, which
 * renders as the day before anywhere west of Greenwich — and a date with no time of day never meant an instant in the
 * first place.
 */
export const formatShortDate = (date: string | null | undefined, lang = 'en') => {
  if (!date) return ''

  const parsed = DATE_ONLY.test(date) ? new Date(`${date}T00:00:00`) : new Date(date)

  if (Number.isNaN(parsed.getTime())) return ''

  return parsed.toLocaleDateString(lang, { year: 'numeric', month: 'short', day: 'numeric' })
}
