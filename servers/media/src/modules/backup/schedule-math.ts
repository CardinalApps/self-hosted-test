import { createHash } from 'node:crypto'

import { ScheduleUnit } from './types'

export const DEFAULT_JITTER_WINDOW_MS = 15 * 60 * 1000

const MS_PER_HOUR = 60 * 60 * 1000
const MS_PER_DAY = 24 * MS_PER_HOUR

// Only used to guess how many intervals separate two instants; the guess is then walked to the
// exact occurrence, so an average month is accurate enough here.
const NOMINAL_INTERVAL_MS: Record<ScheduleUnit, number> = {
  hour: MS_PER_HOUR,
  day: MS_PER_DAY,
  week: 7 * MS_PER_DAY,
  month: 30.436875 * MS_PER_DAY,
}

export type ScheduleSpec = {
  anchorAt: Date,
  every: number,
  unit: ScheduleUnit,
  // "HH:MM" in `timeZone`. Meaningless for hourly schedules, which ignore it.
  timeOfDay?: string | null,
  timeZone?: string,
}

type CivilTime = {
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  millisecond: number,
}

/**
 * The next instant this schedule fires, strictly after `after`.
 *
 * Occurrences are counted from the anchor rather than from the previous run, so a schedule that
 * fires late — or not at all, while the server was off — returns to its original phase instead of
 * sliding forward by however long the delay was.
 *
 * Hourly schedules are elapsed time. Longer units are calendar arithmetic in `timeZone`, which is
 * what keeps "every day at 02:30" at 02:30 on the days either side of a daylight saving change.
 */
export function nextOccurrenceAfter(spec: ScheduleSpec, after: Date): Date {
  const reference = after.getTime()
  const occurrence = (index: number) => occurrenceAt(spec, index)

  let index = Math.floor((reference - spec.anchorAt.getTime()) / (NOMINAL_INTERVAL_MS[spec.unit] * spec.every))

  if (!Number.isFinite(index) || index < 0) {
    index = 0
  }

  while (index > 0 && occurrence(index - 1) > reference) {
    index--
  }

  while (occurrence(index) <= reference) {
    index++
  }

  return new Date(occurrence(index))
}

/**
 * This instance's fixed offset into the jitter window, in [0, windowMs).
 *
 * Every server told to back up at 03:00 would otherwise start within the same second of each other.
 * The offset is derived from the instance's identity rather than drawn at random so it survives a
 * restart: a server that drifts to a new offset on every boot smears its own schedule instead.
 */
export function scheduleJitterMs(identity: string, windowMs: number = DEFAULT_JITTER_WINDOW_MS): number {
  if (windowMs <= 0) {
    return 0
  }

  return createHash('sha256').update(identity).digest().readUInt32BE(0) % windowMs
}

function occurrenceAt(spec: ScheduleSpec, index: number): number {
  if (spec.unit === 'hour') {
    return spec.anchorAt.getTime() + index * spec.every * MS_PER_HOUR
  }

  const timeZone = spec.timeZone ?? localTimeZone()
  const anchor = civilTimeIn(spec.anchorAt, timeZone)
  const step = index * spec.every
  const civil = spec.unit === 'month'
    ? addMonths(anchor, step)
    : addDays(anchor, spec.unit === 'week' ? step * 7 : step)

  return civilToInstant(withTimeOfDay(civil, spec.timeOfDay), timeZone)
}

function addDays(civil: CivilTime, days: number): CivilTime {
  const shifted = new Date(Date.UTC(civil.year, civil.month - 1, civil.day + days))

  return {
    ...civil,
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

/*
 * Months are counted, then the day of the month is clamped to whatever the target month has. The
 * clamp reads the anchor's day every time rather than the previous occurrence's, so a schedule
 * anchored on the 31st comes back to the 31st after a February instead of staying on the 28th.
 */
function addMonths(civil: CivilTime, months: number): CivilTime {
  const absolute = civil.year * 12 + (civil.month - 1) + months
  const year = Math.floor(absolute / 12)
  const month = absolute - year * 12 + 1

  return { ...civil, year, month, day: Math.min(civil.day, daysInMonth(year, month)) }
}

function withTimeOfDay(civil: CivilTime, timeOfDay?: string | null): CivilTime {
  const match = timeOfDay?.match(/^(\d{1,2}):(\d{2})$/)

  if (!match) {
    return civil
  }

  return { ...civil, hour: Number(match[1]), minute: Number(match[2]), second: 0, millisecond: 0 }
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

/*
 * A wall-clock time is turned into an instant by guessing the zone's offset and correcting it once,
 * which settles everywhere except the two hours a year the offset itself moves. Those are decided
 * deliberately: a wall-clock time that happened twice runs at the first of the two, and one that
 * never happened runs at the same distance past the gap as it was into it (02:30 becomes 03:30 on
 * a spring-forward morning). Both keep the schedule at one run per calendar day.
 */
function civilToInstant(civil: CivilTime, timeZone: string): number {
  const asIfUtc = Date.UTC(
    civil.year,
    civil.month - 1,
    civil.day,
    civil.hour,
    civil.minute,
    civil.second,
    civil.millisecond,
  )

  const firstOffset = offsetAt(asIfUtc, timeZone)
  const firstGuess = asIfUtc - firstOffset
  const secondOffset = offsetAt(firstGuess, timeZone)

  if (secondOffset === firstOffset) {
    return firstGuess
  }

  const secondGuess = asIfUtc - secondOffset

  return offsetAt(secondGuess, timeZone) === secondOffset
    ? Math.min(firstGuess, secondGuess)
    : Math.max(firstGuess, secondGuess)
}

function offsetAt(instant: number, timeZone: string): number {
  const civil = civilTimeIn(new Date(instant), timeZone)
  const asIfUtc = Date.UTC(civil.year, civil.month - 1, civil.day, civil.hour, civil.minute, civil.second)

  return asIfUtc - Math.floor(instant / 1000) * 1000
}

function civilTimeIn(instant: Date, timeZone: string): CivilTime {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant)

  const at = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)

  return {
    year: at('year'),
    month: at('month'),
    day: at('day'),
    hour: at('hour') % 24,
    minute: at('minute'),
    second: at('second'),
    millisecond: instant.getMilliseconds(),
  }
}
