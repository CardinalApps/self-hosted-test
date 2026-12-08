import { Logger } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'

import { EventService } from '../event/event.service'
import { JobEvents } from './events'
import { JobQueueService } from './job-queue.service'
import { JobService } from './job.service'

let service: JobQueueService
let getJobs: jest.Mock
let subscribers: Record<string, () => void>
let errorLog: jest.SpyInstance
let unhandledRejections: unknown[]

const rejectionListener = (reason: unknown) => {
  unhandledRejections.push(reason)
}

const databaseDown = () => Object.assign(
  new Error('getaddrinfo ENOTFOUND database.example'),
  { code: 'ENOTFOUND' },
)

/**
 * Node reports a rejection as unhandled only after the microtask queue drains, so the
 * listener has nothing to see until the event loop has turned over.
 */
const eventLoopTurn = () => new Promise((resolve) => setImmediate(resolve))

beforeEach(() => {
  unhandledRejections = []
  process.on('unhandledRejection', rejectionListener)

  errorLog = jest.spyOn(Logger, 'error').mockImplementation(() => undefined)
  jest.spyOn(Logger, 'debug').mockImplementation(() => undefined)
  jest.spyOn(Logger, 'log').mockImplementation(() => undefined)

  getJobs = jest.fn().mockResolvedValue([[], 0])
  subscribers = {}

  const eventService = {
    subscribePrivate: (_instance: unknown, type: string, subscriber: () => void) => {
      subscribers[type] = subscriber
    },
    emitPublic: jest.fn(),
  }

  service = new JobQueueService(
    {} as ModuleRef,
    eventService as unknown as EventService,
    { getJobs } as unknown as JobService,
  )
})

afterEach(async () => {
  await service.onModuleDestroy()
  process.off('unhandledRejection', rejectionListener)
  jest.restoreAllMocks()
})

describe('when the database cannot be reached', () => {
  it('survives a failed progress poll', async () => {
    getJobs.mockRejectedValue(databaseDown())

    service.updatePublicProgress()
    await eventLoopTurn()

    expect(unhandledRejections).toEqual([])
  })

  it('survives a failed queue poll', async () => {
    getJobs.mockRejectedValue(databaseDown())

    subscribers[JobEvents.START]()
    await eventLoopTurn()

    expect(unhandledRejections).toEqual([])
  })

  it('keeps trying to resume interrupted jobs until the database answers', async () => {
    const push = jest.spyOn(service.queue, 'push').mockImplementation(() => undefined)
    const job = { id: 1 }
    getJobs.mockRejectedValueOnce(databaseDown()).mockResolvedValue([[job], 1])
    jest.useFakeTimers({ doNotFake: ['setImmediate'] })

    try {
      await service.onModuleInit()

      jest.runOnlyPendingTimers()
      await eventLoopTurn()
      expect(push).not.toHaveBeenCalled()

      jest.runOnlyPendingTimers()
      await eventLoopTurn()
    } finally {
      jest.useRealTimers()
    }

    expect(unhandledRejections).toEqual([])
    expect(push).toHaveBeenCalledWith(job)
  })

  it('logs an outage once rather than on every poll', async () => {
    getJobs.mockRejectedValue(databaseDown())

    for (let poll = 0; poll < 5; poll++) {
      service.updatePublicProgress()
      subscribers[JobEvents.START]()
      await eventLoopTurn()
    }

    expect(errorLog).toHaveBeenCalledTimes(1)
  })

  it('logs the next outage after the database comes back', async () => {
    getJobs.mockRejectedValueOnce(databaseDown())
    service.updatePublicProgress()
    await eventLoopTurn()

    service.updatePublicProgress()
    await eventLoopTurn()

    getJobs.mockRejectedValueOnce(databaseDown())
    service.updatePublicProgress()
    await eventLoopTurn()

    expect(errorLog).toHaveBeenCalledTimes(2)
  })

  it('queues the waiting jobs once the database comes back', async () => {
    getJobs.mockRejectedValueOnce(databaseDown())
    subscribers[JobEvents.START]()
    await eventLoopTurn()

    const push = jest.spyOn(service.queue, 'push').mockImplementation(() => undefined)
    const job = { id: 1 }
    getJobs.mockResolvedValue([[job], 1])
    subscribers[JobEvents.START]()
    await eventLoopTurn()

    expect(push).toHaveBeenCalledWith(job)
  })
})
