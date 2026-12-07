/** @type {import("eslint").Linter.Config} */
import globals from 'globals'
import { brandRules } from '@cardinalapps/eslint-config/brand'
import { config } from '@cardinalapps/eslint-config/react'

export default [
  ...config,
  // Cinema has cut over, so the brand's lint covers all of its source.
  ...brandRules(['src/**/*.{js,jsx,ts,tsx}']),
  {
    // The e2e suites run in Node, beside the app: they call the Media Server themselves, which the client's fetch rule is not about.
    files: ['e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-restricted-globals': 'off' },
  },
]
