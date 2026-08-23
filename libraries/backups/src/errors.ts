// Errors thrown by Secure Backups consumers (the Media Server's backup module, the Backup Server,
// the account portal). Every class extends Error and accepts the standard ES2022 `{ cause }`
// options bag.

export class BackupsError extends Error {
  constructor(message?: string, options?: ErrorOptions) {
    super(message, options)
    this.name = new.target.name
    // Restore prototype chain for environments that transpile `extends Error`
    // (esp. older TS targets — defensive even though ES2021 generally handles
    // it).
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

// A manifest is not readable as JSON-lines + zstd: undecodable bytes, a bad header, an unsupported
// format version, or a line that isn't a well-formed entry.
export class ManifestFormatError extends BackupsError {}

// A manifest ended early — the zstd frame is incomplete or the last line has no terminator. Distinct
// from a format error because it means "incomplete upload/download", not "corrupt data".
export class ManifestTruncatedError extends BackupsError {}
