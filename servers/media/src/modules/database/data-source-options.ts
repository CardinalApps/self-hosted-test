import { Logger } from '@nestjs/common'
import { DataSourceOptions } from 'typeorm'
import { SnakeNamingStrategy } from 'typeorm-naming-strategies'

import { ENTITIES } from './entities'
import { POSTGRES_MIGRATIONS, SQLITE_MIGRATIONS } from '../../migrations'
import { ReleaseChannels } from '../../utils/releaseChannels'
import { registerSQLiteFunctions } from '../../utils/search'
import { Mode, envVar, getCurrentMode, isContainerEnv, getSQLiteDatabaseLocation } from '../../utils/env'

export const MIGRATIONS_TABLE = 'migrations'

const resolveDatabaseLogLevel = () => {
  const level = envVar('DATABASE_LOG_LEVEL', 0) as number
  if (level > 0 && level <= 10) return ['query', 'schema', 'error']
  if (level > 0 && level <= 20) return ['error']
  return false
}

export const resolvePostgresHost = () => {
  const setByUser = envVar('POSTGRES_HOST', false)

  if (setByUser) {
    return setByUser
  }
  if (!isContainerEnv()) {
    return '127.0.0.1'
  }
  if (getCurrentMode() === Mode.DEVELOPMENT) {
    // matches docker compose service name
    return 'cardinal-media-server-pg-dev'
  }

  const releaseChannel = envVar('RELEASE_CHANNEL', false)

  if (!releaseChannel) {
    return Logger.error('Cannot find PostgresSQL database server because RELEASE_CHANNEL is missing.', 'Database')
  }
  if (releaseChannel === ReleaseChannels.BETA) {
    // matches docker compose service name
    return 'cardinal-media-server-beta-postgres-db'
  }
  // matches docker compose service name
  return 'cardinal-media-server-stable-postgres-db'
}

export const isPostgresConfigured = (): boolean => !!envVar('CARDINAL_POSTGRES', false)

/**
 * The DataSource options for whichever database the environment selects. Shared by the
 * app, the migration CLI, and the migration tests, so all three see the same schema.
 * The schema belongs to the migrations: synchronize is never on.
 */
export function buildDataSourceOptions(): DataSourceOptions {
  const common = {
    entities: ENTITIES,
    migrationsTableName: MIGRATIONS_TABLE,
    migrationsTransactionMode: 'each' as const,
    logging: resolveDatabaseLogLevel() as DataSourceOptions['logging'],
    namingStrategy: new SnakeNamingStrategy(),
    synchronize: false,
  }

  if (isPostgresConfigured()) {
    return {
      ...common,
      type: 'postgres',
      host: resolvePostgresHost() as string,
      port: envVar('POSTGRES_PORT', 5432) as number,
      username: envVar('POSTGRES_USER', 'cardinal') as string,
      password: envVar('POSTGRES_PASSWORD', 'cardinal') as string,
      ...(envVar('POSTGRES_DATABASE', false) ? { database: envVar('POSTGRES_DATABASE', undefined) as string } : {}),
      ssl: envVar('POSTGRES_SSL', false) as boolean,
      migrations: POSTGRES_MIGRATIONS,
    }
  }

  return {
    ...common,
    type: 'better-sqlite3',
    database: getSQLiteDatabaseLocation(),
    prepareDatabase: registerSQLiteFunctions,
    migrations: SQLITE_MIGRATIONS,
  }
}
