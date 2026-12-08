import { Injectable, NestMiddleware } from '@nestjs/common'
import { Request, Response, NextFunction } from 'express'

import { log, LogModule, LogLevel } from '../utils/logging'
import { redactSessionIds } from '../modules/transcoding/hls/session-tag'

/* HTML5 Audio and EventSource cannot set headers, so those requests carry their
   JWT in the query string. The path is worth logging; the credential is not. */
const SECRET_QUERY_PARAMS = ['token', 'authorization']

/**
 * The request path with its query string, minus any credential travelling in it: query tokens,
 * and the transcode session ids that authorise playlists and segments by being in the path.
 */
export const loggableUrl = (originalUrl: string): string => {
  const [rawPath, search] = originalUrl.split('?')
  const path = redactSessionIds(rawPath)

  if (!search) {
    return path
  }

  const params = new URLSearchParams(search)

  for (const name of SECRET_QUERY_PARAMS) {
    if (params.has(name)) {
      params.set(name, 'REDACTED')
    }
  }

  return `${path}?${params.toString()}`
}

@Injectable()
export class HTTPLoggerMiddleware implements NestMiddleware {
  use(request: Request, response: Response, next: NextFunction): void {
    const { hostname, method, originalUrl } = request
    const url = loggableUrl(originalUrl)

    /*
      A request that takes the process down with it never reaches the close
      handler, so at Debug the arrival is logged too. That line is the only
      record of which request was in flight when the log just stops.
    */
    log(LogModule.HTTP, LogLevel.DEBUG, `--> [${hostname}] ${method} ${url}`)

    response.on('close', () => {
      const { statusCode } = response
      log(LogModule.HTTP, LogLevel.INFO, `${statusCode} [${hostname}] ${method} ${url}`)
    })

    next()
  }
}
