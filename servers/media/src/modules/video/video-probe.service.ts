import * as path from 'path'
import { Inject, Injectable, Optional } from '@nestjs/common'

import { ProbeProvider, VideoProbeResult } from './types'
import { VideoProbeProviderName } from './video.entity'
import { HeaderProbeProvider } from './providers/header-probe.provider'
import { FfprobeProbeProvider } from './providers/ffprobe-probe.provider'

import { log, LogLevel, LogModule } from '../../utils/logging'

export const VIDEO_PROBE_PROVIDERS = Symbol('VIDEO_PROBE_PROVIDERS')

/**
 * Probes a video file through the first provider that supports it and is available: ffprobe
 * when it runs on this machine, and the in-house header readers otherwise.
 */
@Injectable()
export class VideoProbeService {
  private readonly providers: ProbeProvider[]

  constructor(@Optional() @Inject(VIDEO_PROBE_PROVIDERS) providers?: ProbeProvider[]) {
    const header = new HeaderProbeProvider()

    this.providers = providers ?? [new FfprobeProbeProvider(header), header]
  }

  /**
   * A provider that fails on a file hands it to the next one, so a file ffprobe chokes on is
   * still indexed from its header.
   */
  async probe(absolutePath: string): Promise<VideoProbeResult> {
    const extension = path.extname(absolutePath)
    const candidates = await this.availableProviders(extension)

    if (!candidates.length) {
      throw new Error(`No probe provider supports ${extension || absolutePath}`)
    }

    let lastError: Error

    for (const provider of candidates) {
      try {
        return await provider.probe(absolutePath)
      } catch (error) {
        lastError = error

        if (provider !== candidates[candidates.length - 1]) {
          log(LogModule.INDEXING, LogLevel.INFO, `The ${provider.name} probe failed for ${path.basename(absolutePath)}, falling back: ${error?.message}`)
        }
      }
    }

    throw lastError
  }

  // Whether any provider can read this file, so callers can skip it before opening it.
  supports(absolutePathOrExtension: string): boolean {
    const extension = path.extname(absolutePathOrExtension) || absolutePathOrExtension

    return this.providers.some((provider) => provider.supports(extension))
  }

  /**
   * The provider a probe of this file would come from.
   */
  async providerFor(absolutePathOrExtension: string): Promise<ProbeProvider | undefined> {
    const extension = path.extname(absolutePathOrExtension) || absolutePathOrExtension

    return (await this.availableProviders(extension))[0]
  }

  /**
   * One provider by name, whether or not it is available, for work that must come from it.
   */
  provider(name: VideoProbeProviderName): ProbeProvider | undefined {
    return this.providers.find((provider) => provider.name === name)
  }

  private async availableProviders(extension: string): Promise<ProbeProvider[]> {
    const available: ProbeProvider[] = []

    for (const provider of this.providers) {
      if (provider.supports(extension) && await provider.isAvailable()) {
        available.push(provider)
      }
    }

    return available
  }
}
