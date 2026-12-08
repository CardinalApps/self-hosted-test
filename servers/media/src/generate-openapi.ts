import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { NestFactory } from '@nestjs/core'
import { SwaggerModule } from '@nestjs/swagger'
import { VersioningType } from '@nestjs/common'
import { NestExpressApplication } from '@nestjs/platform-express'

/**
 * Writes the committed OpenAPI specification.
 *
 * This has to boot the real application, compiled by the Nest CLI, because the
 * @nestjs/swagger CLI plugin is what derives the DTO schemas from the
 * TypeScript types. Producing the document any other way (ts-node, ts-jest)
 * silently drops most of `components.schemas`.
 */
async function generate() {
  process.env.TZ = 'UTC'

  /**
   * Isolate the boot from the machine's real Media Server data, and from a
   * shell that happens to point the server at Postgres. The app directory is
   * derived from the home directory, so both of those have to move.
   */
  const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-openapi-'))
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.HOME = scratchDir
  process.env.NODE_ENV = 'development'
  process.env.CARDINAL_POSTGRES = 'false'
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.SQLITE_PATH = path.join(scratchDir, 'openapi.sqlite3.db')

  const { AppModule } = await import('./modules/app/app.module')
  const { setupOpenApiDoc } = await import('./utils/openApi')

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: false,
  })

  app.setGlobalPrefix('api')
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  })

  const document = SwaggerModule.createDocument(app, setupOpenApiDoc())

  fs.writeFileSync(path.join(__dirname, '..', 'openapi.json'), `${JSON.stringify(document, null, 2)}\n`)

  await app.close()
  fs.rmSync(scratchDir, { recursive: true, force: true })
}

generate().catch((error) => {
  console.error(error)
  process.exit(1)
})
