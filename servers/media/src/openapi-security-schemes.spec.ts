import * as fs from 'fs'
import * as path from 'path'

/*
  OpenAPI 3 only allows [a-zA-Z0-9._-] in component keys, and strict generators (swift-openapi-generator,
  among others) reject a spec that breaks the rule. These run against the committed openapi.json, like
  openapi-enum-fidelity.spec.ts.
*/

const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi.json'), 'utf8'))
const schemes: string[] = Object.keys(spec.components.securitySchemes)

const requirements = (): string[] => [
  ...(spec.security ?? []),
  ...Object.values<Record<string, { security?: Record<string, unknown>[] }>>(spec.paths)
    .flatMap((item) => Object.values(item))
    .flatMap((operation) => operation?.security ?? []),
].flatMap((requirement) => Object.keys(requirement))

describe('openapi.json security schemes', () => {
  it('names every scheme with a valid component key', () => {
    expect(schemes.length).toBeGreaterThan(0)
    for (const name of schemes) expect(name).toMatch(/^[a-zA-Z0-9._-]+$/)
  })

  it('names only defined schemes in security requirements', () => {
    for (const name of new Set(requirements())) expect(schemes).toContain(name)
  })
})
