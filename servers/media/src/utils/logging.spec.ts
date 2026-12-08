import { Logger } from '@nestjs/common'

import { getEnabledLogLevels, log, LogLevel, LogModule } from './logging'

const LOG_LEVEL_VARS = [
  'HTTP_LOG_LEVEL',
  'EVENTS_LOG_LEVEL',
  'INDEXING_LOG_LEVEL',
  'JOBS_LOG_LEVEL',
  'TRANSCODER_LOG_LEVEL',
  'DATABASE_LOG_LEVEL',
]

/* eslint-disable turbo/no-undeclared-env-vars -- the levels are read straight from the real env vars */
describe('getEnabledLogLevels', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    LOG_LEVEL_VARS.forEach((name) => delete process.env[name])
    process.env.NODE_ENV = 'production'
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('leaves debug chatter off on a production server', () => {
    const levels = getEnabledLogLevels()

    expect(levels).toContain('log')
    expect(levels).toContain('warn')
    expect(levels).toContain('error')
    expect(levels).not.toContain('debug')
    expect(levels).not.toContain('verbose')
  })

  it('prints everything while developing', () => {
    process.env.NODE_ENV = 'development'

    expect(getEnabledLogLevels()).toContain('debug')
  })

  // The per-module log levels emit through Nest's debug level, so asking for one has to re-enable it
  it.each(LOG_LEVEL_VARS)('prints debug once %s asks for it', (variable) => {
    process.env[variable] = '20'

    expect(getEnabledLogLevels()).toContain('debug')
  })

  it('leaves debug off for a module level that only asks for info', () => {
    process.env.INDEXING_LOG_LEVEL = '10'

    expect(getEnabledLogLevels()).not.toContain('debug')
  })
})

describe('log', () => {
  const originalEnv = { ...process.env }
  let info: jest.SpyInstance
  let debug: jest.SpyInstance

  beforeEach(() => {
    LOG_LEVEL_VARS.forEach((name) => delete process.env[name])
    info = jest.spyOn(Logger, 'log').mockImplementation(() => undefined)
    debug = jest.spyOn(Logger, 'debug').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('says nothing while the module is silent', () => {
    process.env.HTTP_LOG_LEVEL = '0'

    log(LogModule.HTTP, LogLevel.INFO, 'a request')

    expect(info).not.toHaveBeenCalled()
  })

  it('prints info once the module asks for it', () => {
    process.env.HTTP_LOG_LEVEL = '10'

    log(LogModule.HTTP, LogLevel.INFO, 'a request')

    expect(info).toHaveBeenCalled()
  })

  // Asking for info is not asking for the debug rung above it
  it('holds debug back until the module asks for debug', () => {
    process.env.HTTP_LOG_LEVEL = '10'

    log(LogModule.HTTP, LogLevel.DEBUG, 'an arriving request')

    expect(debug).not.toHaveBeenCalled()

    process.env.HTTP_LOG_LEVEL = '20'

    log(LogModule.HTTP, LogLevel.DEBUG, 'an arriving request')

    expect(debug).toHaveBeenCalled()
  })
})
