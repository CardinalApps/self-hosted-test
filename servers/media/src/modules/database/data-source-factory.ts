import * as fs from 'fs'
import * as path from 'path'

import { Logger } from '@nestjs/common'
import { DataSource, DataSourceOptions, Migration, MigrationExecutor } from 'typeorm'

import { MIGRATIONS_TABLE } from './data-source-options'
import { helpCode } from '../../utils/help-codes'

const CONTEXT = 'Database'

/**
 * How many pre-migration SQLite backups to keep. Each one is a full copy of the database.
 */
export const SQLITE_BACKUPS_KEPT = 3

export type SchemaState = 'fresh' | 'pre-migrations' | 'migrated'

/**
 * Creates the app's DataSource and brings its schema up to date before anything else can
 * touch it. Plugged into TypeOrmModule as its dataSourceFactory, so Nest's connection
 * retry behavior wraps everything in here.
 */
export async function createDataSource(options: DataSourceOptions): Promise<DataSource> {
  const dataSource = new DataSource({ ...options, synchronize: false, migrationsRun: false } as DataSourceOptions)
  await dataSource.initialize()

  try {
    await prepareSchema(dataSource)
  } catch (error) {
    await dataSource.destroy()
    throw error
  }

  return dataSource
}

/**
 * Runs whatever the database needs to match the code:
 *
 * - fresh: every migration, which builds the schema from nothing.
 * - pre-migrations: a database created while the schema was managed by TypeORM's
 *   synchronize. It gets one last synchronize, which converges it on the current
 *   entities, and then every shipped migration is recorded as applied without running.
 * - migrated: the pending migrations, each in its own transaction.
 */
export async function prepareSchema(dataSource: DataSource): Promise<SchemaState> {
  const state = await detectSchemaState(dataSource)

  if (state === 'pre-migrations') {
    await crossOverFromSynchronize(dataSource)
    return state
  }

  const pending = await pendingMigrations(dataSource)

  if (!pending.length) {
    return state
  }

  const backup = state === 'migrated' ? await backupSQLite(dataSource, `before-${pending[0].name}`) : null

  Logger.log(`Running ${pending.length} database migration(s): ${pending.map((migration) => migration.name).join(', ')}`, CONTEXT)

  try {
    await dataSource.runMigrations({ transaction: 'each' })
  } catch (error) {
    logMigrationFailure(error, backup)
    throw error
  }

  return state
}

export async function detectSchemaState(dataSource: DataSource): Promise<SchemaState> {
  const tables = await listTables(dataSource)

  if (tables.includes(MIGRATIONS_TABLE)) {
    return 'migrated'
  }

  return tables.length ? 'pre-migrations' : 'fresh'
}

async function listTables(dataSource: DataSource): Promise<string[]> {
  const rows: { name: string }[] = dataSource.options.type === 'postgres'
    ? await dataSource.query(
        `SELECT table_name AS name FROM information_schema.tables
         WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`,
      )
    : await dataSource.query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)

  return rows.map((row) => row.name)
}

async function pendingMigrations(dataSource: DataSource): Promise<Migration[]> {
  const queryRunner = dataSource.createQueryRunner()

  try {
    return await new MigrationExecutor(dataSource, queryRunner).getPendingMigrations()
  } finally {
    await queryRunner.release()
  }
}

/**
 * The one-time hand-over from synchronize to migrations. The final synchronize does
 * exactly what every boot did before migrations existed, so a database from any older
 * release arrives at the current schema. Every shipped migration is then stamped as
 * applied, because that schema already contains everything they would have done.
 */
async function crossOverFromSynchronize(dataSource: DataSource): Promise<void> {
  Logger.log('This database predates migrations. Converging it with a final schema sync before handing it over.', CONTEXT)

  const backup = await backupSQLite(dataSource, 'before-migrations')

  try {
    await runPreSynchronizeFixups(dataSource)
    await dataSource.synchronize()
    await dataSource.runMigrations({ fake: true, transaction: 'all' })
  } catch (error) {
    logMigrationFailure(error, backup)
    throw error
  }

  Logger.log('The database is now managed by migrations.', CONTEXT)
}

function logMigrationFailure(error: unknown, backup: string | null): void {
  const restore = backup ? ` A copy of the database from before the upgrade is at ${backup}.` : ''
  Logger.error(`The database upgrade failed and the server cannot start: ${(error as Error)?.message}.${restore} ${helpCode('0019')}`, CONTEXT)
}

/**
 * Copies the SQLite database aside before its schema changes, and prunes the oldest
 * copies. VACUUM INTO writes a single consistent file even while WAL mode is on.
 *
 * The file is named after the change it precedes, so a server that crash-loops on the
 * same migration keeps the one backup it made first instead of filling the disk.
 * Postgres has no equivalent: its migrations run in transactions and roll back cleanly
 * on failure, and its operators snapshot their own databases.
 */
export async function backupSQLite(dataSource: DataSource, label: string): Promise<string | null> {
  const database = dataSource.options.type === 'better-sqlite3' ? dataSource.options.database : null

  if (!database || database === ':memory:') {
    return null
  }

  const directory = path.join(path.dirname(database), 'migration-backups')
  const target = path.join(directory, `${path.basename(database)}.${label}`)

  if (fs.existsSync(target)) {
    return target
  }

  fs.mkdirSync(directory, { recursive: true })
  await dataSource.query(`VACUUM INTO ?`, [target])
  Logger.log(`Backed up the database to ${target} before upgrading it`, CONTEXT)

  pruneBackups(directory, path.basename(database))

  return target
}

function pruneBackups(directory: string, databaseName: string): void {
  const backups = fs.readdirSync(directory)
    .filter((name) => name.startsWith(`${databaseName}.before-`))
    .map((name) => ({ file: path.join(directory, name), modified: fs.statSync(path.join(directory, name)).mtimeMs }))
    .sort((a, b) => b.modified - a.modified)

  for (const stale of backups.slice(SQLITE_BACKUPS_KEPT)) {
    fs.rmSync(stale.file, { force: true })
  }
}

/**
 * Raw-SQL repairs that the cross-over's final synchronize needs on databases from older
 * releases. Every fixup must be idempotent and must no-op on fresh databases. This dies
 * with the cross-over path.
 */
export async function runPreSynchronizeFixups(dataSource: DataSource): Promise<void> {
  await convertQueueItemPositionToDouble(dataSource)
}

/**
 * `playback_queue_item.position` changed from integer to double precision when queue
 * positions became fractional. TypeORM applies a type change by dropping and re-adding
 * the column, which Postgres rejects on a non-empty table (the re-added NOT NULL column
 * has no values for the existing rows), leaving the server unable to boot - and even on
 * an empty table it would discard the stored positions. Converting the column in place
 * keeps the values and lets synchronize find the type it expects.
 *
 * SQLite doesn't need this fixup: TypeORM rebuilds SQLite tables by copying rows into a
 * new table, which carries the position values over.
 */
async function convertQueueItemPositionToDouble(dataSource: DataSource): Promise<void> {
  if (dataSource.options.type !== 'postgres') {
    return
  }

  const columns = await dataSource.query(
    `SELECT data_type FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'playback_queue_item'
       AND column_name = 'position'`,
  )

  if (!columns.length || columns[0].data_type === 'double precision') {
    return
  }

  Logger.log(`Converting playback_queue_item.position from ${columns[0].data_type} to double precision`, CONTEXT)

  await dataSource.query(
    `ALTER TABLE "playback_queue_item"
     ALTER COLUMN "position" TYPE double precision USING "position"::double precision`,
  )
}
