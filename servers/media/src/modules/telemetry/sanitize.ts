import { MAX_EVENTS_PER_REQUEST, TelemetryEvent, TelemetryPropValue } from './types'

const TYPE_PATTERN = /^[a-z0-9_]+(\.[a-z0-9_]+)*$/
const MAX_TYPE_LENGTH = 64

const PROP_KEY_PATTERN = /^[a-z0-9_]+$/
const MAX_PROP_KEYS = 12

/* Wide enough for the shapes clients are allowed to send - route patterns
   (`/album/:id`), duration buckets (`5-15m`), versions - and narrow enough that
   a title, filename, search term or error message cannot travel as one. */
const PROP_VALUE_PATTERN = /^[A-Za-z0-9_.:/<>+-]+$/
const MAX_PROP_VALUE_LENGTH = 64
const MAX_PROP_NUMBER = 1_000_000

function sanitizeValue(value: unknown): TelemetryPropValue | undefined {
  if (typeof value === 'boolean') {
    return value
  }

  if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_PROP_NUMBER) {
    return Math.round(value)
  }

  if (typeof value === 'string'
    && value.length > 0
    && value.length <= MAX_PROP_VALUE_LENGTH
    && PROP_VALUE_PATTERN.test(value)) {
    return value
  }

  return undefined
}

function sanitizeProps(props: unknown): Record<string, TelemetryPropValue> | undefined {
  if (!props || typeof props !== 'object' || Array.isArray(props)) {
    return undefined
  }

  const sanitized: Record<string, TelemetryPropValue> = {}

  for (const [key, value] of Object.entries(props)) {
    if (Object.keys(sanitized).length >= MAX_PROP_KEYS) {
      break
    }
    if (!PROP_KEY_PATTERN.test(key)) {
      continue
    }

    const sanitizedValue = sanitizeValue(value)
    if (sanitizedValue !== undefined) {
      sanitized[key] = sanitizedValue
    }
  }

  return Object.keys(sanitized).length ? sanitized : undefined
}

/**
 * Reduces whatever a client posted to a shape that cannot carry user content.
 *
 * Event types are passed through rather than allowlisted here: the set of types
 * belongs to the client apps and the intake server, and this server has no way
 * to stay in step with a client that is newer than it is. What it does enforce
 * is that a type is an identifier and that every prop is a short, enumerable
 * value - so an unrecognised type costs a rejected event at the intake server
 * rather than free-form text leaving the installation.
 */
export function sanitizeEvents(events: unknown[]): TelemetryEvent[] {
  if (!Array.isArray(events)) {
    return []
  }

  const sanitized: TelemetryEvent[] = []

  for (const event of events) {
    if (sanitized.length >= MAX_EVENTS_PER_REQUEST) {
      break
    }
    if (!event || typeof event !== 'object') {
      continue
    }

    const { type, props } = event as { type?: unknown, props?: unknown }

    if (typeof type !== 'string' || type.length > MAX_TYPE_LENGTH || !TYPE_PATTERN.test(type)) {
      continue
    }

    const sanitizedProps = sanitizeProps(props)

    sanitized.push(sanitizedProps ? { type, props: sanitizedProps } : { type })
  }

  return sanitized
}
