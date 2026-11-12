/**
 * Authoring and inspection tool for the Media Server's database migrations.
 *
 *   pnpm db:migration generate <Name>   Diff the entities against what the existing migrations build, on
 *                                       both SQLite and Postgres, and write the pair of migrations.
 *   pnpm db:migration create <Name>     Write an empty pair, for a hand-written (data) migration.
 *   pnpm db:migration check             Fail if the entities differ from what the migrations build.
 *   pnpm db:migration show              List the applied and pending migrations of the configured database.
 *   pnpm db:migration revert            Undo the last applied migration on the configured database.
 *
 * generate and check build scratch databases and never touch the configured one: a temp file for
 * SQLite, and a throwaway database on the configured Postgres server (the dev compose stack).
 *
 * Each driver runs in its own child process, because the entities read CARDINAL_POSTGRES when their
 * decorators run (UuidColumn picks a different default per driver).
 */
import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

import type { DataSource, DataSourceOptions } from 'typeorm'

type Driver = 'sqlite' | 'postgres'

const DRIVERS: Driver[] = ['sqlite', 'postgres']
const MIGRATIONS_DIR = path.resolve(__dirname, '../src/migrations')
const MIGRATION_FILE = /^(\d{13})-([A-Za-z0-9]+)\.ts$/

if (fs.existsSync(path.resolve(__dirname, '../.env'))) {
  process.loadEnvFile(path.resolve(__dirname, '../.env'))
}

const [command, name] = process.argv.slice(2)
// eslint-disable-next-line turbo/no-undeclared-env-vars
const childDriver = process.env.CARDINAL_MIGRATION_DRIVER as Driver | undefined

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

async function main() {
  if (childDriver) {
    return runChild(childDriver)
  }

  switch (command) {
    case 'generate':
    case 'create':
      assertName(name)
      return forEachDriver({ CARDINAL_MIGRATION_TIMESTAMP: String(Date.now()) })
    case 'check':
      return forEachDriver({})
    case 'show':
    case 'revert':
      return runChild(process.env.CARDINAL_POSTGRES === 'true' ? 'postgres' : 'sqlite')
    default:
      console.error('Usage: pnpm db:migration <generate <Name> | create <Name> | check | show | revert>')
      process.exit(1)
  }
}

function assertName(value?: string) {
  if (!value || !/^[A-Z][A-Za-z0-9]+$/.test(value)) {
    console.error('Name the migration in PascalCase, e.g. `pnpm db:migration generate AddTrackLyrics`')
    process.exit(1)
  }
}

function forEachDriver(env: Record<string, string>) {
  const failed = DRIVERS.filter((driver) => {
    const result = spawnSync(process.execPath, ['-r', 'ts-node/register/transpile-only', __filename, ...process.argv.slice(2)], {
      stdio: 'inherit',
      env: {
        ...process.env,
        ...env,
        CARDINAL_MIGRATION_DRIVER: driver,
        CARDINAL_POSTGRES: driver === 'postgres' ? 'true' : 'false',
      },
    })
    return result.status !== 0
  })

  if (failed.length) {
    process.exit(1)
  }

  if (command === 'generate' || command === 'create') {
    DRIVERS.forEach(writeIndex)
  }
}

async function runChild(driver: Driver) {
  switch (command) {
    case 'generate':
      return withScratchDatabase(driver, (dataSource) => generate(driver, dataSource))
    case 'create':
      return writeMigration(driver, [], [])
    case 'check':
      return withScratchDatabase(driver, (dataSource) => check(driver, dataSource))
    case 'show':
      return withConfiguredDatabase(show)
    case 'revert':
      return withConfiguredDatabase((dataSource) => dataSource.undoLastMigration({ transaction: 'each' }))
  }
}

async function generate(driver: Driver, dataSource: DataSource) {
  const { upQueries, downQueries } = await dataSource.driver.createSchemaBuilder().log()

  if (!upQueries.length) {
    console.log(`[${driver}] The entities match the migrations, so this migration is empty.`)
  }

  writeMigration(driver, upQueries, downQueries.reverse())
}

async function check(driver: Driver, dataSource: DataSource) {
  const { upQueries } = await dataSource.driver.createSchemaBuilder().log()

  if (upQueries.length) {
    console.error(`[${driver}] The entities differ from what the migrations build. Run \`pnpm db:migration generate <Name>\`. Missing:`)
    upQueries.forEach((query) => console.error(`  ${query.query}`))
    process.exitCode = 1
    return
  }

  console.log(`[${driver}] The migrations match the entities.`)
}

async function show(dataSource: DataSource) {
  const { MigrationExecutor } = await import('typeorm')
  const executor = new MigrationExecutor(dataSource)
  const executed = new Set((await executor.getExecutedMigrations()).map((migration) => migration.name))

  for (const migration of await executor.getAllMigrations()) {
    console.log(`${executed.has(migration.name) ? '[x]' : '[ ]'} ${migration.name}`)
  }
}

interface SqlQuery {
  query: string
  parameters?: unknown[]
}

function writeMigration(driver: Driver, up: SqlQuery[], down: SqlQuery[]) {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  const timestamp = process.env.CARDINAL_MIGRATION_TIMESTAMP
  const className = `${name}${timestamp}`
  const file = path.join(MIGRATIONS_DIR, driver, `${timestamp}-${name}.ts`)

  const body = (queries: SqlQuery[]) => queries.length
    ? queries.map(statement).join('\n')
    : '    // Nothing to do on this database.'

  fs.writeFileSync(file, [
    `import { MigrationInterface, QueryRunner } from 'typeorm'`,
    ``,
    `export class ${className} implements MigrationInterface {`,
    `  name = '${className}'`,
    ``,
    `  public async up(queryRunner: QueryRunner): Promise<void> {`,
    body(up),
    `  }`,
    ``,
    `  public async down(queryRunner: QueryRunner): Promise<void> {`,
    body(down),
    `  }`,
    `}`,
    ``,
  ].join('\n'))

  console.log(`[${driver}] Wrote ${path.relative(process.cwd(), file)}`)
}

function statement({ query, parameters }: SqlQuery): string {
  const sql = query.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
  const params = parameters?.length ? `, ${JSON.stringify(parameters)}` : ''
  return `    await queryRunner.query(\`${sql}\`${params})`
}

function writeIndex(driver: Driver) {
  const directory = path.join(MIGRATIONS_DIR, driver)
  const migrations = fs.readdirSync(directory)
    .map((file) => file.match(MIGRATION_FILE))
    .filter((match): match is RegExpMatchArray => !!match)
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([file, timestamp, migrationName]) => ({ module: `./${file.replace(/\.ts$/, '')}`, className: `${migrationName}${timestamp}` }))

  fs.writeFileSync(path.join(directory, 'index.ts'), [
    '// Generated by `pnpm db:migration`. Lists every migration in this folder, oldest first.',
    '',
    ...migrations.map((migration) => `import { ${migration.className} } from '${migration.module}'`),
    ...(migrations.length ? [''] : []),
    `export const MIGRATIONS = [${migrations.length ? '\n' + migrations.map((migration) => `  ${migration.className},`).join('\n') + '\n' : ''}]`,
    '',
  ].join('\n'))
}

async function withScratchDatabase(driver: Driver, work: (dataSource: DataSource) => Promise<void>) {
  const { DataSource } = await import('typeorm')
  const { buildDataSourceOptions } = await import('../src/modules/database/data-source-options')
  const options = { ...buildDataSourceOptions(), logging: false } as DataSourceOptions

  if (driver === 'sqlite') {
    const file = path.join(os.tmpdir(), `cardinal-migration-scratch-${process.pid}.sqlite3`)
    const dataSource = new DataSource({ ...options, database: file } as DataSourceOptions)
    try {
      await dataSource.initialize()
      await dataSource.runMigrations({ transaction: 'each' })
      await work(dataSource)
    } finally {
      if (dataSource.isInitialized) await dataSource.destroy()
      fs.rmSync(file, { force: true })
    }
    return
  }

  const scratch = `cardinal_migration_scratch_${process.pid}`
  const admin = new DataSource({ ...options, entities: [], migrations: [] } as DataSourceOptions)

  try {
    await admin.initialize()
  } catch (error) {
    console.error(`[postgres] Cannot reach the Postgres server at ${(options as { host?: string }).host}. Start the dev databases (compose/databases) or set the POSTGRES_* variables.`)
    throw error
  }

  await admin.query(`CREATE DATABASE "${scratch}"`)
  const dataSource = new DataSource({ ...options, database: scratch } as DataSourceOptions)

  try {
    await dataSource.initialize()
    await dataSource.runMigrations({ transaction: 'each' })
    await work(dataSource)
  } finally {
    if (dataSource.isInitialized) await dataSource.destroy()
    await admin.query(`DROP DATABASE IF EXISTS "${scratch}"`)
    await admin.destroy()
  }
}

async function withConfiguredDatabase(work: (dataSource: DataSource) => Promise<unknown>) {
  const { DataSource } = await import('typeorm')
  const { buildDataSourceOptions } = await import('../src/modules/database/data-source-options')
  const dataSource = new DataSource(buildDataSourceOptions())

  await dataSource.initialize()
  try {
    await work(dataSource)
  } finally {
    await dataSource.destroy()
  }
}
