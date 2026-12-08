import { SettingsFieldFactory, SupportedCardinalApp, SupportedLang } from '../types'
import i18n from '../i18n'

export const UPTIME_PING_INTERVAL_SLUG = 'uptime_ping_interval'

/*
 * The durations both halves of Uptime are configured in. The grace period is measured in the same
 * units as the interval, so the two lists are one list.
 */
export const UPTIME_INTERVAL_OPTIONS = [
  { value: '1m', label: '1 minute' },
  { value: '2m', label: '2 minutes' },
  { value: '5m', label: '5 minutes' },
  { value: '10m', label: '10 minutes' },
  { value: '15m', label: '15 minutes' },
  { value: '30m', label: '30 minutes' },
  { value: '1h', label: '1 hour' },
]

const SECONDS_BY_VALUE: Record<string, number> = {
  '1m': 60,
  '2m': 120,
  '5m': 300,
  '10m': 600,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
}

/**
 * Turns one of the duration values into seconds. An unrecognised or missing
 * value counts as the shortest choice, which is also what a fresh install has.
 */
export function uptimeIntervalSeconds(value: unknown): number {
  return SECONDS_BY_VALUE[value as string] ?? SECONDS_BY_VALUE['1m']
}

export const uptimePingIntervalFactory: SettingsFieldFactory = (_app: SupportedCardinalApp, lang: SupportedLang) => ({
  slug: UPTIME_PING_INTERVAL_SLUG,
  label: i18n?.['settings.uptime-ping-interval.label']?.[lang],
  description: i18n?.['settings.uptime-ping-interval.desc']?.[lang],
  type: 'select',
  storage: 'media_server',
  defaultValue: '1m',
  options: UPTIME_INTERVAL_OPTIONS,
})
