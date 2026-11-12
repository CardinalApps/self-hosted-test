import * as fs from 'fs'
import * as path from 'path'
import { DataSource, DataSourceOptions } from 'typeorm'

import { backupSQLite, createDataSource, detectSchemaState, SQLITE_BACKUPS_KEPT } from '../../../src/modules/database/data-source-factory'
import { MIGRATIONS_TABLE } from '../../../src/modules/database/data-source-options'
import { createScratchDatabase, listTables, schemaDrift, ScratchDatabase } from '../../helpers/scratch-database'

/*
  Runs on whichever database CARDINAL_POSTGRES selects. The integration suite covers
  SQLite; `pnpm test:migrations:postgres` runs this file against Postgres.
*/

let scratch: ScratchDatabase
const open: DataSource[] = []

const connect = async (options: DataSourceOptions = scratch.options) => {
  const dataSource = new DataSource(options)
  await dataSource.initialize()
  open.push(dataSource)
  return dataSource
}

const boot = async () => {
  const dataSource = await createDataSource(scratch.options)
  open.push(dataSource)
  return dataSource
}

const close = async () => {
  for (const dataSource of open.splice(0)) {
    if (dataSource.isInitialized) {
      await dataSource.destroy()
    }
  }
}

const appliedMigrations = async (dataSource: DataSource): Promise<string[]> => {
  const rows: { name: string }[] = await dataSource.query(`SELECT name FROM "${MIGRATIONS_TABLE}" ORDER BY id`)
  return rows.map((row) => row.name)
}

const shippedMigrations = (dataSource: DataSource) => dataSource.migrations.map((migration) => migration.name)

const sqliteBackupDirectory = () => path.join(path.dirname(scratch.options.database as string), 'migration-backups')

beforeEach(async () => {
  scratch = await createScratchDatabase()
})

afterEach(async () => {
  await close()
  await scratch.drop()
})

describe('a fresh database', () => {
  it('is built by the migrations alone and matches the entities', async () => {
    expect(await detectSchemaState(await connect())).toBe('fresh')
    await close()

    const dataSource = await boot()

    expect(await appliedMigrations(dataSource)).toEqual(shippedMigrations(dataSource))
    expect(await schemaDrift(dataSource)).toEqual([])
  })

  it('has nothing to do on the next boot', async () => {
    await boot()
    await close()

    const dataSource = await boot()

    expect(await detectSchemaState(dataSource)).toBe('migrated')
    expect(await appliedMigrations(dataSource)).toEqual(shippedMigrations(dataSource))
    if (dataSource.options.type === 'better-sqlite3') {
      expect(fs.existsSync(sqliteBackupDirectory())).toBe(false)
    }
  })
})

describe('a database created while synchronize managed the schema', () => {
  /*
    Builds what an older release left behind: a synchronized schema with data in it,
    missing a table and an index that later releases added, plus a duplicate junction
    index that those releases created at boot and the entities don't declare.
  */
  const createPreMigrationDatabase = async () => {
    const legacy = await connect()
    await legacy.synchronize()
    await legacy.query(`CREATE INDEX idx_music_track_artists_music_artist_id ON music_track_artists_music_artist (music_artist_id)`)
    await legacy.query(`INSERT INTO "option" ("name", "value") VALUES ('legacy_marker', 'kept')`)
    await legacy.query(`DROP TABLE "invitation"`)
    await legacy.query(`DROP INDEX "idx_movie_active_sort_title"`)
    await close()
  }

  it('crosses over: one final sync, then every migration is stamped without running', async () => {
    await createPreMigrationDatabase()
    expect(await detectSchemaState(await connect())).toBe('pre-migrations')
    await close()

    const dataSource = await boot()

    expect(await appliedMigrations(dataSource)).toEqual(shippedMigrations(dataSource))
    expect(await listTables(dataSource)).toContain('invitation')
    expect(await schemaDrift(dataSource)).toEqual([])
    expect(await dataSource.query(`SELECT "value" FROM "option" WHERE "name" = 'legacy_marker'`)).toEqual([{ value: 'kept' }])
  })

  it('backs up a SQLite database before converging it', async () => {
    await createPreMigrationDatabase()

    await boot()

    if (scratch.options.type === 'better-sqlite3') {
      const backup = path.join(sqliteBackupDirectory(), `${path.basename(scratch.options.database as string)}.before-migrations`)
      const copy = await connect({ ...scratch.options, database: backup } as DataSourceOptions)
      expect(await listTables(copy)).not.toContain(MIGRATIONS_TABLE)
      expect(await listTables(copy)).not.toContain('invitation')
    }
  })

  it('takes the normal path on the boot after the cross-over', async () => {
    await createPreMigrationDatabase()
    await boot()
    await close()

    const dataSource = await boot()

    expect(await detectSchemaState(dataSource)).toBe('migrated')
    expect(await schemaDrift(dataSource)).toEqual([])
  })
})

describe('reverting', () => {
  it('every migration can be undone and re-applied', async () => {
    const dataSource = await boot()

    for (let remaining = dataSource.migrations.length; remaining > 0; remaining--) {
      await dataSource.undoLastMigration({ transaction: 'each' })
    }

    expect(await listTables(dataSource)).toEqual([MIGRATIONS_TABLE])

    await dataSource.runMigrations({ transaction: 'each' })

    expect(await schemaDrift(dataSource)).toEqual([])
  })
})

describe('a failing migration', () => {
  class Broken9999999999999 {
    name = 'Broken9999999999999'

    async up(queryRunner: { query: (sql: string) => Promise<unknown> }) {
      await queryRunner.query(`CREATE TABLE "broken_marker" ("id" integer)`)
      throw new Error('boom')
    }

    async down() {}
  }

  it('stops the boot, rolls back, and keeps one backup across retries', async () => {
    await boot()
    await close()

    const options = { ...scratch.options, migrations: [...(scratch.options.migrations as unknown[]), Broken9999999999999] } as DataSourceOptions

    await expect(createDataSource(options)).rejects.toThrow('boom')
    await expect(createDataSource(options)).rejects.toThrow('boom')

    const dataSource = await connect()
    expect(await listTables(dataSource)).not.toContain('broken_marker')
    expect(await appliedMigrations(dataSource)).not.toContain('Broken9999999999999')

    if (scratch.options.type === 'better-sqlite3') {
      expect(fs.readdirSync(sqliteBackupDirectory())).toEqual([`${path.basename(scratch.options.database as string)}.before-Broken9999999999999`])
    }
  })
})

describe('SQLite backups', () => {
  it(`keeps only the newest ${SQLITE_BACKUPS_KEPT}`, async () => {
    if (scratch.options.type !== 'better-sqlite3') {
      return
    }

    const dataSource = await connect()
    for (const label of ['before-A', 'before-B', 'before-C', 'before-D', 'before-E']) {
      await backupSQLite(dataSource, label)
    }

    expect(fs.readdirSync(sqliteBackupDirectory())).toHaveLength(SQLITE_BACKUPS_KEPT)
  })
})
