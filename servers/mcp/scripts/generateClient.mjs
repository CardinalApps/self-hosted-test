// Generates src/generated/mediaApi.ts from this package's own vendored copy of
// the Media Server OpenAPI document. It never reads the Media Server's live
// spec: the snapshot in spec/ is the API version this client is built against,
// and moving to a newer one is a deliberate act (see the sync:spec script).
//
// Run with --check to verify the committed output matches the vendored spec.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import openapiTS, { astToString } from 'openapi-typescript'

const here = dirname(fileURLToPath(import.meta.url))

export const PACKAGE_ROOT = resolve(here, '..')
export const SPEC_PATH = resolve(PACKAGE_ROOT, 'spec/openapi.json')
export const OUTPUT_PATH = resolve(PACKAGE_ROOT, 'src/generated/mediaApi.ts')

const BANNER = `/**
 * GENERATED FILE — DO NOT EDIT BY HAND.
 *
 * Source: servers/mcp/spec/openapi.json (this package's vendored snapshot)
 * Regenerate: pnpm --filter @cardinalapps/mcp-server generate:client
 * Take a newer snapshot: pnpm --filter @cardinalapps/mcp-server sync:spec
 */

/* eslint-disable */

`

export async function generateClient() {
  const spec = JSON.parse(readFileSync(SPEC_PATH, 'utf8'))

  // Many Media Server responses are documented with a bare `{"type":"object"}`
  // or an `example` only. Without this the generator emits `Record<string,
  // never>`, which makes every property access an error.
  const ast = await openapiTS(spec, { emptyObjectsUnknown: true })

  return BANNER + astToString(ast)
}

async function main() {
  const generated = await generateClient()
  const specLabel = relative(PACKAGE_ROOT, SPEC_PATH)
  const check = process.argv.includes('--check')

  if (check) {
    let committed
    try {
      committed = readFileSync(OUTPUT_PATH, 'utf8')
    } catch {
      console.error(`Missing ${OUTPUT_PATH}. Run: pnpm generate:client`)
      process.exit(1)
    }

    if (committed !== generated) {
      console.error(
        `Generated client is stale — it does not match ${specLabel}.\n` +
        'Run: pnpm --filter @cardinalapps/mcp-server generate:client',
      )
      process.exit(1)
    }

    console.log(`Generated client is up to date with ${specLabel}.`)
    return
  }

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true })
  writeFileSync(OUTPUT_PATH, generated)
  console.log(`Wrote ${OUTPUT_PATH} from ${specLabel}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main()
}
