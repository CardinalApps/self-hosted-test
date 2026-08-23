// A backed-up media domain. Cinema arrives later; the manifest format does not change when it does.
export type BackupSection = 'music' | 'photos'

// Chosen per backup at creation and immutable afterwards. Restore coverage is spent 1:1 for
// `standard` and 2:1 for `long_term`.
export type StorageClass = 'standard' | 'long_term'

// Backup sessions may only create blobs; restore sessions may only read them.
export type SessionKind = 'backup' | 'restore'

// One logical file in a snapshot. `libraryId`/`libraryName` are nullable because Photos libraries
// do not exist yet and whole-section backups have no library to name — populating them later is
// not a format change.
export type ManifestEntry = {
  path: string,
  section: BackupSection,
  libraryId: string | null,
  libraryName: string | null,
  size: number,
  mtime: number,
  sha256: string,
  contentId: string,
}

// Line 0 of every manifest. `createdAt` matches the `<ISO-ts>` segment of the manifest's blob path.
export type ManifestHeader = {
  v: number,
  backupId: string,
  createdAt: string,
}

export type ManifestReader = {
  header: ManifestHeader,
  entries: AsyncIterableIterator<ManifestEntry>,
}

// Argon2id cost, without the salt. Kept separate from Argon2idParams so a default cost can be
// declared as a constant and paired with a freshly generated salt at setup.
export type Argon2idCost = {
  memoryKiB: number,
  iterations: number,
  parallelism: number,
}

export type ByteSource = AsyncIterable<Uint8Array> | Iterable<Uint8Array>

export type EntrySource = AsyncIterable<ManifestEntry> | Iterable<ManifestEntry>
