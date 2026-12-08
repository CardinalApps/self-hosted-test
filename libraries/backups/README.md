# @cardinalapps/backups

Isomorphic library shared by the Cardinal Media Server, the Backup Server, and the account portal — everything that reads or writes Cardinal Secure Backups data.

Phase 1 ships:

- TypeScript types for manifest entries, manifest headers, storage classes, and session kinds.
- Storage-layout path builders (`blobs/`, `manifests/`, `keys/`) and the manifest format version.
- Error classes thrown by Secure Backups consumers.
- Content-ID derivation: plain `sha256` for unencrypted backups, `HMAC-SHA256(rootKey, sha256)` for end-to-end encrypted ones.
- A streaming JSON-lines + zstd manifest writer and reader.
- The end-to-end crypto: Argon2id key derivation, root-key wrapping, HKDF file keys, streaming chunked AES-256-GCM, and the recovery kit.

## End-to-end encryption

Optional per backup. The construction, in the order a backup job uses it:

1. `deriveKek(passphrase, params)` — Argon2id (via `hash-wasm`, the one primitive WebCrypto lacks) turns
   the passphrase into a 256-bit key-encryption key. The cost defaults to 64 MiB / 3 iterations /
   parallelism 1 and travels with the wrapped key, so it can be raised later without stranding old backups.
2. `generateRootKey()` / `wrapRootKey(rootKey, kek, params)` — a random 256-bit data root key, sealed under
   the KEK with AES-256-GCM. The wrapped blob is the exact byte content of `keys/<backupId>`; Cardinal never
   sees anything else. `unwrapRootKey(blob, passphrase)` re-derives the KEK from the parameters inside the
   blob, so a restoring client needs only the passphrase.
3. `deriveFileKey(rootKey, sha256(plaintext))` — HKDF-SHA256 salted with the file's own digest. Identical
   files inside one backup therefore encrypt to identical bytes (deduplication survives encryption) while
   two accounts, whose root keys differ, share nothing.
4. `encryptFile(fileKey, plaintext)` / `decryptFile(fileKey, ciphertext)` — streaming AES-256-GCM in 8 MiB
   chunks. Both are async generators and neither ever holds the whole file.
5. `createRecoveryKit(rootKey, meta)` — the downloadable escape hatch. It carries the raw root key, so it
   bypasses the passphrase entirely; lost passphrase **and** lost kit means the backup is gone, by design.

### Ciphertext layout (a wire format — extend, never redefine)

There are no headers and no length framing. A file is a run of sealed chunks: every one is
`CHUNK_SIZE + 16` bytes except the last. Each chunk is AES-256-GCM with

- nonce = `ascii('cbf1') || uint64be(chunkIndex)`, derived rather than random — safe only because the file
  key is unique per plaintext, and required for the ciphertext to be reproducible;
- AAD = `formatVersion || uint64be(chunkIndex) || isFinal`, which is what makes a reordered, substituted, or
  duplicated chunk a forgery rather than a silent success.

Every file ends with a chunk whose AAD says `isFinal`, even when that chunk is empty (an exact multiple of
8 MiB, or an empty file, whose ciphertext is a lone 16-byte tag). So a full-size chunk is never the last
one, which is how the reader tells them apart — and how a truncated download becomes a
`CiphertextTruncatedError` instead of a shorter file.

## Manifest format

A manifest is a zstd stream whose plaintext is UTF-8 JSON-lines. Line 0 is the header
(`{"v":1,"backupId":…,"createdAt":…}`); every line after it is one `ManifestEntry`. Every line —
including the last — ends in `\n`, which is how a reader tells a complete manifest from a partial
download.

Compression runs on Node only (manifests are written by the Media Server and by nothing else) via
`node:zlib`'s built-in zstd. Decompression is pure JS (`fzstd`), so browsers and Workers read
manifests with no WASM payload.

## Consuming the package

Like the other workspace libraries, consumers import from the CJS build:

```ts
import { blobPath, openManifest } from '@cardinalapps/backups/dist/cjs'
```

## Scripts

- `pnpm build` — compile TypeScript to `dist/cjs/` and drop the CJS-flavoured `package.json` so Node treats the output as CommonJS.
- `pnpm typecheck` — type-check only.
- `pnpm test:unit` — Jest unit tests.
- `pnpm lint` — ESLint.
