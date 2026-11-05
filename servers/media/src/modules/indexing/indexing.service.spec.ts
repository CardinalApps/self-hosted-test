import { describe, test, expect } from '@jest/globals'

import { IndexingService } from './indexing.service'
import { RunType } from './enums'
import { NewRunOptions } from './types'

describe('IndexingService public run', () => {
  const options: NewRunOptions = {
    user: { userId: 'b2d6c5a0-7f3e-4b1e-9a51-2c8d1f0e6a77', username: 'owner', password: null, cardinalId: 'cloud-user' },
    runType: RunType.FULL,
    mediaTypes: { music: true, photos: false, movies: true, tv: true },
  }

  // Sent to every SSE subscriber and to GET /index/state, so it must not carry the user who started the run
  test('leaves the user out of the run options', () => {
    const service = Object.create(IndexingService.prototype) as IndexingService
    Object.assign(service, { currentRun: service.newInMemoryRun('run-1', options) })

    const run = service.getCurrentRunPublic()

    expect(run.options).toEqual({ runType: RunType.FULL, mediaTypes: options.mediaTypes })
    expect(JSON.stringify(run)).not.toContain('owner')
    expect(service.getCurrentRun().user).toBe(options.user)
  })
})
