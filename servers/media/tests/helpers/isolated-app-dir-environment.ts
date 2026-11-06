import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { TestEnvironment } from 'jest-environment-node'
import type { EnvironmentContext, JestEnvironmentConfig } from '@jest/environment'

/*
 * Gives every spec file its own app directory so no integration test reads or writes the developer's real app
 * data (thumbnail cache, signing secret, ...). Cleanup lives in teardown() because it runs after the spec's own
 * afterAll hooks, which still need the directory while the app shuts down.
 */
export default class IsolatedAppDirEnvironment extends TestEnvironment {
  private readonly appDir = path.join(os.tmpdir(), `cardinal-test-appdir-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`)

  constructor(config: JestEnvironmentConfig, context: EnvironmentContext) {
    super(config, context)
    this.global.process.env.CARDINAL_APP_DIR = this.appDir
  }

  async teardown(): Promise<void> {
    fs.rmSync(this.appDir, { recursive: true, force: true })
    await super.teardown()
  }
}
