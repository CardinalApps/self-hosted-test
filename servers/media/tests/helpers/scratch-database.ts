import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { DataSource, DataSourceOptions } from 'typeorm'

import { buildDataSourceOptions } from '../../src/modules/database/data-source-options'

export interface ScratchDatabase {
  options: DataSourceOptions
  drop: () => Promise<void>
}

let counter = 0

/**
 * An empty database of whichever kind CARDINAL_POSTGRES selects: a temp file for
 * SQLite, or a new database on the configured Postgres server.
 */
export async function createScratchDatabase(): Promise<ScratchDatabase> {
  const base = { ...buildDataSourceOptions(), logging: false } as DataSourceOptions
  const name = `cardinal_test_${process.pid}_${Date.now()}_${counter++}`

  if (base.type !== 'postgres') {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-migrations-'))
    return {
      options: { ...base, database: path.join(directory, `${name}.sqlite3`) } as DataSourceOptions,
      drop: async () => fs.rmSync(directory, { recursive: true, force: true }),
    }
  }

  const admin = new DataSource({ ...base, entities: [], migrations: [] } as DataSourceOptions)
  await admin.initialize()
  await admin.query(`CREATE DATABASE "${name}"`)

  return {
    options: { ...base, database: name } as DataSourceOptions,
    drop: async () => {
      await admin.query(`DROP DATABASE IF EXISTS "${name}"`)
      await admin.destroy()
    },
  }
}

export async function listTables(dataSource: DataSource): Promise<string[]> {
  const rows: { name: string }[] = dataSource.options.type === 'postgres'
    ? await dataSource.query(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`)
    : await dataSource.query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
  return rows.map((row) => row.name).sort()
}

/**
 * The statements synchronize would still run against this database. Empty means the
 * schema matches the entities exactly.
 */
export async function schemaDrift(dataSource: DataSource): Promise<string[]> {
  const { upQueries } = await dataSource.driver.createSchemaBuilder().log()
  return upQueries.map((query) => query.query)
}
