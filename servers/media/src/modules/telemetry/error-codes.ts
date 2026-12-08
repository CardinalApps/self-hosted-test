/**
 * The complete set of failures this server reports. Codes follow the
 * dot-namespaced convention already used by the cloud backup jobs.
 *
 * Deliberately small and telemetry-scoped: a media-server-wide taxonomy is a
 * separate piece of work. A failure is only worth a member here if it is both
 * actionable and reportable - a send failure on the events endpoint, for
 * instance, cannot report itself over the endpoint that just failed.
 */
export enum TelemetryErrorCode {
  CENSUS_SEND_FAILED = 'telemetry.census.send_failed',
  FACTS_UNAVAILABLE = 'telemetry.facts.unavailable',
  CLIENT_BATCH_REJECTED = 'telemetry.ingest.batch_rejected',
}

const KNOWN_CODES: ReadonlySet<string> = new Set(Object.values(TelemetryErrorCode))

/**
 * Guards the boundary the type system cannot: a caller reaching the sender from
 * plain JavaScript, or through a cast, still cannot smuggle a raw message out.
 */
export function isTelemetryErrorCode(value: unknown): value is TelemetryErrorCode {
  return typeof value === 'string' && KNOWN_CODES.has(value)
}
