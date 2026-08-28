import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common'
import { Observable } from 'rxjs'
import { finalize } from 'rxjs/operators'

import { TelemetryService } from './telemetry.service'

/**
 * Times HTTP requests and hands each one to the telemetry service as a bucket.
 *
 * Nothing about which request was timed is kept: no path, no route, no method,
 * no status. A per-path timing would tie a duration to a piece of the library,
 * which is exactly the sort of thing the census must not be able to describe.
 */
@Injectable()
export class TelemetryTimingInterceptor implements NestInterceptor {
  constructor(private readonly telemetryService: TelemetryService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http' || !this.telemetryService.isEnabled()) {
      return next.handle()
    }

    const startedAt = Date.now()

    return next.handle().pipe(finalize(() => {
      this.telemetryService.recordRequestDuration(Date.now() - startedAt)
      this.telemetryService.tick()
    }))
  }
}
