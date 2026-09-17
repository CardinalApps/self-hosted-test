import { RunLogDiff } from '../../entities/run-log.entity'

/**
 * A metadata row as both MusicTrackMetadata and VideoMetadata shape it.
 */
export type MetadataRowLike = {
  metadataFormat?: string,
  metaKey?: string,
  metaValue?: string | null,
}

/**
 * A flat map of `"<metadataFormat>:<metaKey>" => serializedValue`, namespaced by
 * format so `embedded:title` and `fs-structure:title` never collide.
 */
export type MetadataSnapshot = Map<string, string | null>

/**
 * Which groups of derived fields changed between two snapshots, keyed by the
 * group names the caller passed in.
 */
export type GroupedMetadataDiff = {
  changedKeys: string[],
  groups: Record<string, boolean>,
  anyChanged: boolean,
}

/**
 * Converts any metadata row array into a flat snapshot map. This is the same
 * representation the database holds, so comparing two snapshots is reliable
 * change detection.
 */
export function buildMetadataSnapshot(rows: MetadataRowLike[]): MetadataSnapshot {
  const map: MetadataSnapshot = new Map()
  for (const row of rows) {
    map.set(`${row.metadataFormat}:${row.metaKey}`, row.metaValue ?? null)
  }
  return map
}

/**
 * Compares two snapshots and reports which of the caller's key groups changed.
 * Pass the stored snapshot first and the freshly extracted one second.
 */
export function diffMetadataSnapshots(
  oldSnapshot: MetadataSnapshot,
  newSnapshot: MetadataSnapshot,
  keyGroups: Record<string, Set<string>>,
): GroupedMetadataDiff {
  const allKeys = new Set([...oldSnapshot.keys(), ...newSnapshot.keys()])
  const changedKeys: string[] = []

  for (const key of allKeys) {
    if (oldSnapshot.get(key) !== newSnapshot.get(key)) {
      changedKeys.push(key)
    }
  }

  const groups: Record<string, boolean> = {}
  let anyChanged = false

  for (const [group, keys] of Object.entries(keyGroups)) {
    groups[group] = changedKeys.some((key) => keys.has(key))
    anyChanged = anyChanged || groups[group]
  }

  return { changedKeys, groups, anyChanged }
}

/**
 * Turns the changed keys into the before/after map the run log stores on a
 * FILE_UPDATED row.
 */
export function buildRunLogDiff(
  oldSnapshot: MetadataSnapshot,
  newSnapshot: MetadataSnapshot,
  changedKeys: string[],
): RunLogDiff {
  const diff: RunLogDiff = {}

  for (const key of changedKeys) {
    diff[key] = {
      from: oldSnapshot.get(key) ?? null,
      to: newSnapshot.get(key) ?? null,
    }
  }

  return diff
}
