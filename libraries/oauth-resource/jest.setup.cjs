// Jest runs each test file in a VM context that doesn't inherit `globalThis.crypto`, which jose needs.
if (typeof globalThis.crypto === 'undefined') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  globalThis.crypto = require('node:crypto').webcrypto
}
