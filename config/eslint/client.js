import { config as baseConfig } from './base.js'
import { config as brandedConfig } from './branded.js'

const message =
  'Client code never calls fetch directly against a Cardinal server. Use the fetchers in ' +
  '@cardinalapps/topology (fetchAuthAPI, mediaServerAPI, fetchRemoteAccessAPI, ...): they own ' +
  'the hostnames, the relay path, and which header each token travels in. A wrapper that only ' +
  'injects fetch into a library that owns the URL may disable this rule on that line, with a reason.'

/**
 * Shared ESLint configuration for packages whose code runs in a Cardinal client app: the web
 * apps and the libraries they are built from. Adds the one rule that has no place in server code,
 * where a bare `fetch` is legitimate.
 *
 * @type {import("eslint").Linter.Config}
 * */
export const config = [
  ...baseConfig,
  ...brandedConfig,
  {
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message }],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'fetch', message },
        { object: 'globalThis', property: 'fetch', message },
      ],
    },
  },
  {
    // Tests and stories stub the global to observe requests; that is the one place a bare fetch belongs.
    files: [
      '**/*.test.*',
      '**/*.spec.*',
      '**/*.stories.*',
      '**/test/**',
    ],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
]
