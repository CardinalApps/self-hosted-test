import * as path from 'path'
import { Injectable } from '@nestjs/common'

import { ProbeProvider, VideoProbeResult } from './types'
import { HeaderProbeProvider } from './providers/header-probe.provider'

/**
 * Probes a video file through the configured provider. Phase 1 is the in-house
 * header reader; the ffprobe provider slots in behind the same interface later.
 */
@Injectable()
export class VideoProbeService {
  private readonly providers: ProbeProvider[] = [new HeaderProbeProvider()]

  async probe(absolutePath: string): Promise<VideoProbeResult> {
    const extension = path.extname(absolutePath)
    const provider = this.providers.find((candidate) => candidate.supports(extension))

    if (!provider) {
      throw new Error(`No probe provider supports ${extension || absolutePath}`)
    }

    return provider.probe(absolutePath)
  }

  // Whether any provider can read this file, so callers can skip it before opening it.
  supports(absolutePathOrExtension: string): boolean {
    const extension = path.extname(absolutePathOrExtension) || absolutePathOrExtension

    return this.providers.some((provider) => provider.supports(extension))
  }

  /**
   * The provider that would run, so the indexer can stamp `probeProvider` and
   * `probeVersion` onto a row without probing first.
   */
  providerFor(absolutePathOrExtension: string): ProbeProvider | undefined {
    const extension = path.extname(absolutePathOrExtension) || absolutePathOrExtension

    return this.providers.find((provider) => provider.supports(extension))
  }
}
