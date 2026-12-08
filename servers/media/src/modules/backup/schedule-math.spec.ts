import {
  DEFAULT_JITTER_WINDOW_MS,
  nextOccurrenceAfter,
  scheduleJitterMs,
} from './schedule-math'

const TORONTO = 'America/Toronto'

// The local wall clock an instant lands on, read straight from the platform rather than from the
// code under test.
function localOf(date: Date, timeZone = TORONTO): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
  }).formatToParts(date)

  const at = (type: string) => parts.find((part) => part.type === type)!.value

  return `${at('weekday')} ${at('year')}-${at('month')}-${at('day')} ${at('hour')}:${at('minute')}`
}

describe('nextOccurrenceAfter', () => {
  describe('hour schedules', () => {
    it('advances by whole hours at the low bound', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')

      const next = nextOccurrenceAfter({ anchorAt, every: 1, unit: 'hour', timeZone: TORONTO }, anchorAt)

      expect(next.toISOString()).toBe('2026-03-01T11:00:00.000Z')
    })

    it('advances by whole hours at the high bound', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')

      const next = nextOccurrenceAfter({ anchorAt, every: 12, unit: 'hour', timeZone: TORONTO }, anchorAt)

      expect(next.toISOString()).toBe('2026-03-01T22:00:00.000Z')
    })

    it('keeps the anchor phase after many intervals rather than drifting from the reference', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')
      const wokeUpLate = new Date('2026-03-01T14:37:12.000Z')

      const next = nextOccurrenceAfter({ anchorAt, every: 2, unit: 'hour', timeZone: TORONTO }, wokeUpLate)

      expect(next.toISOString()).toBe('2026-03-01T16:00:00.000Z')
    })

    it('ignores a time of day', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')

      const next = nextOccurrenceAfter(
        { anchorAt, every: 1, unit: 'hour', timeOfDay: '03:00', timeZone: TORONTO },
        anchorAt,
      )

      expect(next.toISOString()).toBe('2026-03-01T11:00:00.000Z')
    })

    it('is pure elapsed time across a daylight saving change', () => {
      const anchorAt = new Date('2026-03-08T05:00:00.000Z')

      const next = nextOccurrenceAfter({ anchorAt, every: 1, unit: 'hour', timeZone: TORONTO }, anchorAt)

      expect(next.getTime() - anchorAt.getTime()).toBe(60 * 60 * 1000)
    })
  })

  describe('day schedules', () => {
    it('keeps the anchor time of day at the low bound', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')

      const next = nextOccurrenceAfter({ anchorAt, every: 1, unit: 'day', timeZone: TORONTO }, anchorAt)

      expect(localOf(next)).toBe('Mon 2026-03-02 05:00')
    })

    it('keeps the anchor time of day at the high bound', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')

      const next = nextOccurrenceAfter({ anchorAt, every: 12, unit: 'day', timeZone: TORONTO }, anchorAt)

      expect(localOf(next)).toBe('Fri 2026-03-13 05:00')
    })

    it('honours a time of day', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')

      const next = nextOccurrenceAfter(
        { anchorAt, every: 1, unit: 'day', timeOfDay: '21:10', timeZone: TORONTO },
        anchorAt,
      )

      expect(localOf(next)).toBe('Sun 2026-03-01 21:10')
    })

    it('rolls to the next day once the time of day has passed', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')
      const afterTonightsRun = new Date('2026-03-02T02:11:00.000Z')

      const next = nextOccurrenceAfter(
        { anchorAt, every: 1, unit: 'day', timeOfDay: '21:10', timeZone: TORONTO },
        afterTonightsRun,
      )

      expect(localOf(next)).toBe('Mon 2026-03-02 21:10')
    })
  })

  describe('week schedules', () => {
    it('advances by whole weeks at both bounds', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')

      const one = nextOccurrenceAfter({ anchorAt, every: 1, unit: 'week', timeZone: TORONTO }, anchorAt)
      const twelve = nextOccurrenceAfter({ anchorAt, every: 12, unit: 'week', timeZone: TORONTO }, anchorAt)

      expect(localOf(one)).toBe('Sun 2026-03-08 05:00')
      expect(localOf(twelve)).toBe('Sun 2026-05-24 05:00')
    })

    it('is still Sunday 21:10 after ten fires', () => {
      const spec = {
        anchorAt: new Date('2026-03-02T02:10:00.000Z'),
        every: 1,
        unit: 'week' as const,
        timeOfDay: '21:10',
        timeZone: TORONTO,
      }

      let cursor = spec.anchorAt

      for (let fire = 0; fire < 10; fire++) {
        cursor = nextOccurrenceAfter(spec, cursor)
        expect(localOf(cursor)).toMatch(/^Sun \d{4}-\d{2}-\d{2} 21:10$/)
      }

      expect(localOf(cursor)).toBe('Sun 2026-05-10 21:10')
    })
  })

  describe('month schedules', () => {
    it('advances by whole months at both bounds', () => {
      const anchorAt = new Date('2026-03-01T10:00:00.000Z')

      const one = nextOccurrenceAfter({ anchorAt, every: 1, unit: 'month', timeZone: TORONTO }, anchorAt)
      const twelve = nextOccurrenceAfter({ anchorAt, every: 12, unit: 'month', timeZone: TORONTO }, anchorAt)

      expect(localOf(one)).toBe('Wed 2026-04-01 05:00')
      expect(localOf(twelve)).toBe('Mon 2027-03-01 05:00')
    })

    it('clamps to the last day of a short month', () => {
      const spec = {
        anchorAt: new Date('2026-01-31T15:00:00.000Z'),
        every: 1,
        unit: 'month' as const,
        timeZone: TORONTO,
      }

      const february = nextOccurrenceAfter(spec, spec.anchorAt)

      expect(localOf(february)).toBe('Sat 2026-02-28 10:00')
    })

    it('clamps to February 29 in a leap year', () => {
      const spec = {
        anchorAt: new Date('2028-01-31T15:00:00.000Z'),
        every: 1,
        unit: 'month' as const,
        timeZone: TORONTO,
      }

      const february = nextOccurrenceAfter(spec, spec.anchorAt)

      expect(localOf(february)).toBe('Tue 2028-02-29 10:00')
    })

    it('does not lose the anchor day of month to a short month', () => {
      const spec = {
        anchorAt: new Date('2026-01-31T15:00:00.000Z'),
        every: 1,
        unit: 'month' as const,
        timeZone: TORONTO,
      }

      const february = nextOccurrenceAfter(spec, spec.anchorAt)
      const march = nextOccurrenceAfter(spec, february)

      expect(localOf(march)).toBe('Tue 2026-03-31 10:00')
    })
  })

  describe('daylight saving', () => {
    it('fires once on the spring-forward day, shifted out of the missing hour', () => {
      const spec = {
        anchorAt: new Date('2026-03-06T07:30:00.000Z'),
        every: 1,
        unit: 'day' as const,
        timeOfDay: '02:30',
        timeZone: TORONTO,
      }

      const days: string[] = []
      let cursor = spec.anchorAt

      for (let fire = 0; fire < 4; fire++) {
        cursor = nextOccurrenceAfter(spec, cursor)
        days.push(localOf(cursor))
      }

      // 02:30 does not exist on the 8th; the run slides forward by the length of the gap.
      expect(days).toEqual([
        'Sat 2026-03-07 02:30',
        'Sun 2026-03-08 03:30',
        'Mon 2026-03-09 02:30',
        'Tue 2026-03-10 02:30',
      ])
    })

    it('fires once on the fall-back day, at the first of the two 01:30s', () => {
      const spec = {
        anchorAt: new Date('2026-10-31T05:30:00.000Z'),
        every: 1,
        unit: 'day' as const,
        timeOfDay: '01:30',
        timeZone: TORONTO,
      }

      const days: string[] = []
      const instants: string[] = []
      let cursor = spec.anchorAt

      for (let fire = 0; fire < 3; fire++) {
        cursor = nextOccurrenceAfter(spec, cursor)
        days.push(localOf(cursor))
        instants.push(cursor.toISOString())
      }

      expect(days).toEqual([
        'Sun 2026-11-01 01:30',
        'Mon 2026-11-02 01:30',
        'Tue 2026-11-03 01:30',
      ])
      // The earlier (still on daylight time) of the two 01:30s, not the repeat an hour later.
      expect(instants[0]).toBe('2026-11-01T05:30:00.000Z')
    })
  })

  it('returns an instant strictly after the reference', () => {
    const anchorAt = new Date('2026-03-01T10:00:00.000Z')
    const exactlyOnAnOccurrence = new Date('2026-03-03T10:00:00.000Z')

    const next = nextOccurrenceAfter(
      { anchorAt, every: 1, unit: 'day', timeZone: TORONTO },
      exactlyOnAnOccurrence,
    )

    expect(next.toISOString()).toBe('2026-03-04T10:00:00.000Z')
  })

  it('never returns an occurrence before the anchor', () => {
    const anchorAt = new Date('2026-03-01T10:00:00.000Z')
    const beforeSetup = new Date('2026-02-01T10:00:00.000Z')

    const next = nextOccurrenceAfter({ anchorAt, every: 1, unit: 'day', timeZone: TORONTO }, beforeSetup)

    expect(next.getTime()).toBeGreaterThanOrEqual(anchorAt.getTime())
  })
})

describe('scheduleJitterMs', () => {
  it('stays inside the window', () => {
    for (let n = 0; n < 200; n++) {
      const offset = scheduleJitterMs(`instance-${n}`)

      expect(offset).toBeGreaterThanOrEqual(0)
      expect(offset).toBeLessThan(DEFAULT_JITTER_WINDOW_MS)
    }
  })

  it('defaults to a fifteen minute window', () => {
    expect(DEFAULT_JITTER_WINDOW_MS).toBe(15 * 60 * 1000)
  })

  it('gives one identity the same offset every time it is asked', () => {
    expect(scheduleJitterMs('instance-a')).toBe(scheduleJitterMs('instance-a'))
  })

  it('gives different identities different offsets', () => {
    const offsets = new Set(
      Array.from({ length: 50 }, (_unused, n) => scheduleJitterMs(`instance-${n}`)),
    )

    expect(offsets.size).toBeGreaterThan(40)
  })

  it('honours a narrower window', () => {
    for (let n = 0; n < 50; n++) {
      expect(scheduleJitterMs(`instance-${n}`, 60_000)).toBeLessThan(60_000)
    }
  })
})
