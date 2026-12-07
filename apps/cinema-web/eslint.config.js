/** @type {import("eslint").Linter.Config} */
import { brandRules } from '@cardinalapps/eslint-config/brand'
import { config } from '@cardinalapps/eslint-config/react'

// Cinema has cut over, so the brand's lint covers all of its source.
export default [...config, ...brandRules(['src/**/*.{js,jsx,ts,tsx}'])]
