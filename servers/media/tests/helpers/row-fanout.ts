import * as request from 'supertest'
import { DataSource } from 'typeorm'

import { TestApp } from './create-app'

/**
 * Records the SQL of every statement TypeORM runs, so a test can measure how
 * many rows a request actually asked the database for.
 */
export class CapturingLogger {
  public captured: { query: string, parameters?: unknown[] }[] = []
  public capturing = false

  logQuery(query: string, parameters?: unknown[]): void {
    if (this.capturing) {
      this.captured.push({ query, parameters })
    }
  }

  logQueryError(): void {}
  logQuerySlow(): void {}
  logSchemaBuild(): void {}
  logMigration(): void {}
  log(): void {}
}

export type WidestResultSet = (path: string) => Promise<number>

/**
 * Swaps the app's query logger for one that captures SQL while `capturing` is set.
 */
export function captureQueries(testApp: TestApp): CapturingLogger {
  const dataSource = testApp.moduleRef.get(DataSource)
  const logger = new CapturingLogger()
  // TypeORM types the logger as readonly, but it is read fresh on every query
  Object.defineProperty(dataSource, 'logger', { value: logger, writable: true, configurable: true })

  return logger
}

/**
 * Swaps the app's query logger for one that captures SQL, and returns a function that runs a GET
 * and answers with the largest number of rows any one of its SELECTs returned (SQLite only).
 */
export function measureWidestResultSet(testApp: TestApp, authToken: () => string): WidestResultSet {
  const dataSource = testApp.moduleRef.get(DataSource)
  const logger = captureQueries(testApp)

  return async (path: string): Promise<number> => {
    logger.captured = []
    logger.capturing = true

    await request(testApp.app.getHttpServer())
      .get(path)
      .set('Authorization', `Bearer ${authToken()}`)
      .expect(200)

    logger.capturing = false

    let widest = 0

    for (const { query, parameters } of logger.captured) {
      if (!/^\s*SELECT/i.test(query)) {
        continue
      }

      const [{ rows }] = await dataSource.query(
        `SELECT COUNT(*) AS rows FROM (${query})`,
        parameters as unknown[],
      )

      widest = Math.max(widest, Number(rows))
    }

    return widest
  }
}
