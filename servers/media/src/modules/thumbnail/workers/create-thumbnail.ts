import * as worker_threads from 'worker_threads'
import { Logger } from '@nestjs/common'

import { CreateThumbnailWorkerInput, CreatedThumbnail } from '../types'
import { renderThumbnail } from '../render-thumbnail'

const input: CreateThumbnailWorkerInput = worker_threads.workerData

async function createThumbnail() {
  let result: CreatedThumbnail = null

  try {
    const data = await renderThumbnail(input)
    result = {
      ...data,
      absoluteFilePath: input.outputPath,
      relativeSrc: `/${input.cacheDir}/${input.outputFileName}`,
    }
  } catch (error) {
    Logger.error(error, 'Thumbnails')
  }

  worker_threads.parentPort.postMessage(result)
}

createThumbnail()
