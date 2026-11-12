import * as fs from 'fs'
import * as path from 'path'
import { globSync } from 'glob'
import { getMetadataArgsStorage } from 'typeorm'

import { POSTGRES_MIGRATIONS, SQLITE_MIGRATIONS } from '.'
import { ENTITIES } from '../modules/database/entities'
import { BaseEntity } from '../entities/base.entity'

const migrationFiles = (driver: string) => fs.readdirSync(path.join(__dirname, driver)).filter((file) => file !== 'index.ts').sort()

describe('migration trees', () => {
  it('ship the same migrations for SQLite and Postgres', () => {
    expect(SQLITE_MIGRATIONS.map((migration) => migration.name)).toEqual(POSTGRES_MIGRATIONS.map((migration) => migration.name))
    expect(migrationFiles('sqlite')).toEqual(migrationFiles('postgres'))
  })

  it('list every migration file, oldest first', () => {
    for (const [driver, migrations] of [['sqlite', SQLITE_MIGRATIONS], ['postgres', POSTGRES_MIGRATIONS]] as const) {
      const listed = migrations.map((migration) => migration.name)
      const files = migrationFiles(driver).map((file) => file.replace(/^(\d{13})-(\w+)\.ts$/, '$2$1'))
      expect(listed).toEqual(files)
    }
  })
})

describe('ENTITIES', () => {
  it('contains every entity in the codebase', () => {
    const files = globSync('**/*.entity.ts', { cwd: path.join(__dirname, '..') })
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    files.forEach((file) => require(path.join(__dirname, '..', file)))

    const declared = getMetadataArgsStorage().tables
      .filter((table) => table.type === 'regular' && table.target !== BaseEntity)
      .map((table) => (table.target as { name: string }).name)

    expect(ENTITIES.map((entity) => entity.name).sort()).toEqual([...new Set(declared)].sort())
  })
})
