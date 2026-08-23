# @cardinalapps/backups

Isomorphic library shared by the Cardinal Media Server, the Backup Server, and the account portal — everything that reads or writes Cardinal Secure Backups data.

Phase 1 ships:

- TypeScript types for manifest entries, manifest headers, storage classes, and session kinds.
- Storage-layout path builders (`blobs/`, `manifests/`, `keys/`) and the manifest format version.
- Error classes thrown by Secure Backups consumers.
- Content-ID derivation: plain `sha256` for unencrypted backups, `HMAC-SHA256(rootKey, sha256)` for end-to-end encrypted ones.
- A streaming JSON-lines + zstd manifest writer and reader.

The end-to-end crypto (Argon2id, HKDF file keys, chunked AES-256-GCM, key wrapping, recovery kit) lands in a later ticket.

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
