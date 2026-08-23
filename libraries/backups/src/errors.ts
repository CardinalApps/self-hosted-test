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

// The wrapped root key could not be opened. A wrong passphrase and a tampered blob both surface as
// this error with the same message, because AES-GCM cannot tell them apart and neither should we.
export class KeyUnwrapError extends BackupsError {}

// A ciphertext chunk failed its AES-GCM authentication. Substituted, reordered, and duplicated
// chunks all land here too: the chunk index is authenticated, so a chunk out of place is a forgery.
export class ChunkAuthenticationError extends BackupsError {}

// The ciphertext ended without the chunk that marks the end of the file. Distinct from an
// authentication failure because it means "you did not download everything", not "this is a forgery".
export class CiphertextTruncatedError extends BackupsError {}

// A recovery kit is not readable: not JSON, an unsupported version, or missing key material.
export class RecoveryKitFormatError extends BackupsError {}
