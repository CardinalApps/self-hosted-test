import type { ScheduleUnit } from '@cardinalapps/ui/src/store/apis/cloudBackups'

export const SCHEDULE_EVERY_MIN = 1
export const SCHEDULE_EVERY_MAX = 12

export const SCHEDULE_UNITS: ScheduleUnit[] = ['hour', 'day', 'week', 'month']

/* A time of day only means something for schedules that run at most once a day, so an hourly
   schedule has no time control to offer. */
const TIMED_SCHEDULE_UNITS: ScheduleUnit[] = ['day', 'week', 'month']

export function scheduleHasTimeOfDay(unit: ScheduleUnit): boolean {
  return TIMED_SCHEDULE_UNITS.includes(unit)
}

export type SentencePart = { text: string } | { slot: string }

/*
 * The schedule reads as one sentence with dropdowns inside it, so the wording lives in i18n as a
 * whole string and is split around its slots here. Concatenating fragments in JSX would freeze
 * English word order into the layout.
 */
export function splitSentence(template: string): SentencePart[] {
  return template
    .split(/(\{[a-zA-Z]+\})/)
    .filter((piece) => piece !== '')
    .map((piece) => /^\{[a-zA-Z]+\}$/.test(piece)
      ? { slot: piece.slice(1, -1) }
      : { text: piece })
}

function formatClockTime(date: Date): string {
  const hours = date.getHours()
  const meridiem = hours < 12 ? 'AM' : 'PM'

  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(date.getMinutes()).padStart(2, '0')} ${meridiem}`
}

/*
 * With no time of day given, the run time comes from the anchor the Media Server stamps when the
 * schedule is saved — which is the moment of saving. Nothing to preview for an hourly schedule.
 */
export function previewRunTime(anchor: Date, unit: ScheduleUnit): string | null {
  return scheduleHasTimeOfDay(unit) ? formatClockTime(anchor) : null
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return `0 ${BYTE_UNITS[0]}`
  }

  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), BYTE_UNITS.length - 1)
  const value = bytes / Math.pow(1024, exponent)

  return `${value.toFixed(exponent === 0 ? 0 : 1)} ${BYTE_UNITS[exponent]}`
}

const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

export function isValidTimeOfDay(value: string): boolean {
  return TIME_OF_DAY_PATTERN.test(value)
}
