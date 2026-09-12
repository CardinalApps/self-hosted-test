import * as os from 'os'
import * as path from 'path'
import * as Database from 'better-sqlite3'
import { getDataSourceToken } from '@nestjs/typeorm'
import { DataSource } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { readIndexes, IndexShape } from '../../helpers/indexes'
import { SettingsService } from '../../../src/modules/settings/settings.service'
import { CardinalApp } from '../../../src/utils/apps'

let testApp: TestApp
let dataSource: DataSource

const USER_ID = 'account-on-an-upgraded-database'

/**
 * Finds the unique index covering exactly the given columns, in any order. TypeORM decides
 * both the column order and the backing index name, so neither is worth asserting on.
 */
function findUniqueOn(indexes: IndexShape[], columns: string[]): IndexShape | undefined {
  return indexes.find((index) => index.unique
    && index.columns.length === columns.length
    && columns.every((column) => index.columns.includes(column)))
}

/*
  Boots the server against a database created before settings became user-scoped, where
  UNIQUE_SETTING_PER_APP still covered only (app, name). synchronize matches constraints by
  name alone, so a widened constraint reusing the old name is treated as unchanged: the
  two-column index survives the upgrade and every user-scoped write collides with the
  server-wide row that already holds that name.
*/
beforeAll(async () => {
  const dbPath = path.join(os.tmpdir(), `cardinal-setting-constraint-test-${process.pid}-${Date.now()}.sqlite3`)

  const db = new Database(dbPath)
  db.exec(`
    CREATE TABLE "setting" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "app" varchar NOT NULL,
      "name" varchar NOT NULL,
      "value" varchar NOT NULL,
      CONSTRAINT "UNIQUE_SETTING_PER_APP" UNIQUE ("app", "name")
    )
  `)
  db.prepare(`INSERT INTO "setting" ("app", "name", "value") VALUES (?, ?, ?)`).run('global', 'theme', 'light')
  db.close()

  testApp = await createTestApp(dbPath)
  dataSource = testApp.moduleRef.get(getDataSourceToken())
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

describe('booting against a database with the pre-user-scoped setting constraint', () => {
  it('rebuilds the unique constraint to include the owning account', async () => {
    const indexes = await readIndexes(dataSource, 'setting')

    expect(findUniqueOn(indexes, ['app', 'name', 'user_id'])).toBeDefined()
    expect(findUniqueOn(indexes, ['app', 'name'])).toBeUndefined()
  })

  it('stores a user-scoped setting whose name already exists server-wide', async () => {
    const settingsService = testApp.moduleRef.get(SettingsService)

    const written = await settingsService.set(CardinalApp.ADMIN, { theme: 'dark' }, USER_ID)

    expect(written).not.toBeNull()

    const rows = await dataSource.query(`SELECT "value" FROM "setting" WHERE "app" = 'global' AND "name" = 'theme' AND "user_id" = ?`, [USER_ID])

    expect(rows).toHaveLength(1)
    expect(rows[0].value).toBe('dark')
  })

  it('leaves the pre-existing server-wide row in place', async () => {
    const rows = await dataSource.query(`SELECT "value" FROM "setting" WHERE "app" = 'global' AND "name" = 'theme' AND "user_id" = ''`)

    expect(rows).toHaveLength(1)
    expect(rows[0].value).toBe('light')
  })
})
