import type { StorageClass } from '@cardinalapps/backups'

export { StorageClass }

// Where a backup's bytes go. Only Cardinal's own service exists in v1.
export const BACKUP_TARGETS = ['cardinal'] as const
export type BackupTarget = typeof BACKUP_TARGETS[number]

export const SCHEDULE_UNITS = ['hour', 'day', 'week', 'month'] as const
export type ScheduleUnit = typeof SCHEDULE_UNITS[number]

export const STORAGE_CLASSES: readonly StorageClass[] = ['standard', 'long_term']

// The schedule reads as a sentence: "run every {1-12} {unit}". Anything outside the range is a
// different schedule expressed badly — "every 18 months" is an annual schedule with the wrong unit.
export const SCHEDULE_EVERY_MIN = 1
export const SCHEDULE_EVERY_MAX = 12

// A time of day only means something for schedules that run at most once a day.
export const TIMED_SCHEDULE_UNITS: readonly ScheduleUnit[] = ['day', 'week', 'month']

// One untouched answer from the backup service, carried back to the caller as this server's own.
export type BackupsProxyResponse = {
  status: number,
  body: unknown,
}
