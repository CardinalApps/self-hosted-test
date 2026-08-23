/** @type {import("eslint").Linter.Config} */
import { config } from '@cardinalapps/eslint-config/base'

export default [
  ...config,
  {
    // This package runs unchanged in the account portal, so src/ may not reach for a Node builtin.
    // test/ is free to: it only ever runs under Jest, where the vectors are cross-checked against
    // node:crypto. test/browser-compat.spec.ts turns this into a failing gate.
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['node:*'],
          message: 'src/ must stay isomorphic — use WebCrypto or a runtime-guarded dynamic import instead.',
        }],
      }],
    },
  },
]
