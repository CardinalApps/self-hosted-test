import { spawn } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'

import type { Video } from '../video.entity'
import type { VideoStream } from '../video-stream.entity'
import { getAppDir } from '../../../utils/env'
import { isFfmpegBinaryAvailable, resolveFfmpegBinary } from '../../../utils/ffmpeg'
import { log, LogLevel, LogModule } from '../../../utils/logging'
import { subtitleTextToVtt } from './srt-to-vtt'

/*
  Embedded text subtitles, as WebVTT for a <track> element or a Roku's subtitleTracks: what a
  transcoded HLS stream can't carry and a browser can't read out of Matroska.

  Subtitle packets are interleaved through the whole file, so reading one track means reading the
  file. One FFmpeg run therefore writes every text track at once, each in its own format, and the
  same converters as the sidecar files turn them into WebVTT, kept on disk for the file as it is.
*/

// As VideoStream.codec names them; mov_text is indexed as tx3g
export const TEXT_SUBTITLE_CODECS = ['subrip', 'ass', 'ssa', 'webvtt', 'tx3g', 'text']

const EXTRACTION_TIMEOUT_MS = 15 * 60_000

const OUTPUT: Record<string, { args: string[], extension: string }> = {
  subrip: { args: ['-c:s', 'copy', '-f', 'srt'], extension: 'srt' },
  ass: { args: ['-c:s', 'copy', '-f', 'ass'], extension: 'ass' },
  ssa: { args: ['-c:s', 'copy', '-f', 'ass'], extension: 'ass' },
  webvtt: { args: ['-c:s', 'copy', '-f', 'webvtt'], extension: 'vtt' },
}

const TO_SUBRIP = { args: ['-c:s', 'srt', '-f', 'srt'], extension: 'srt' }

export const isTextSubtitle = (stream: Pick<VideoStream, 'kind' | 'codec'>): boolean => (
  stream.kind === 'subtitle' && TEXT_SUBTITLE_CODECS.includes(stream.codec)
)

@Injectable()
export class EmbeddedSubtitleService {
  private extractions = new Map<string, Promise<void>>()

  // Whether this server can extract at all: it takes FFmpeg
  available(): Promise<boolean> {
    return isFfmpegBinaryAvailable('ffmpeg')
  }

  /**
   * One text subtitle track of the video as WebVTT, extracting the video's text tracks first if
   * that hasn't been done for this version of the file.
   */
  async vtt(video: Video, streamIndex: number): Promise<string> {
    const stream = (video.streams ?? []).find((candidate) => candidate.streamIndex === streamIndex)

    if (!stream || !isTextSubtitle(stream)) {
      throw new NotFoundException('The video has no text subtitle track with that index.')
    }

    const file = path.join(this.directory(video), `${streamIndex}.vtt`)

    if (!fs.existsSync(file)) {
      if (!await this.available()) {
        throw new ServiceUnavailableException('This server has no FFmpeg to read embedded subtitles.')
      }

      await this.prepare(video)
    }

    return await fs.promises.readFile(file, 'utf8')
  }

  /**
   * Extracts every text subtitle track of the video, once: callers asking while it runs wait for
   * the same run. Resolves at once when there is nothing to do.
   */
  prepare(video: Video): Promise<void> {
    const directory = this.directory(video)
    const streams = (video.streams ?? []).filter(isTextSubtitle)

    if (!streams.length || streams.every((stream) => fs.existsSync(path.join(directory, `${stream.streamIndex}.vtt`)))) {
      return Promise.resolve()
    }

    const running = this.extractions.get(directory)

    if (running) {
      return running
    }

    const extraction = this.extract(video.file.absolutePath, directory, streams)
      .finally(() => this.extractions.delete(directory))

    this.extractions.set(directory, extraction)

    return extraction
  }

  // One directory per version of the file, so a replaced file never serves the old subtitles
  private directory(video: Video): string {
    const mtime = video.file?.mtime ? new Date(video.file.mtime).getTime() : 0
    return getAppDir('subtitles', `${video.videoId}-${video.file?.size ?? 0}-${mtime}`)
  }

  private async extract(input: string, directory: string, streams: VideoStream[]): Promise<void> {
    const startedAt = Date.now()
    const work = `${directory}.part`

    await fs.promises.rm(work, { recursive: true, force: true })
    await fs.promises.mkdir(work, { recursive: true })

    const outputs = streams.map((stream) => {
      const output = OUTPUT[stream.codec] ?? TO_SUBRIP
      return { stream, output, file: path.join(work, `${stream.streamIndex}.${output.extension}`) }
    })

    const args = [
      '-hide_banner',
      '-nostdin',
      '-loglevel',
      'error',
      '-i',
      input,
      ...outputs.flatMap(({ stream, output, file }) => ['-map', `0:${stream.streamIndex}`, ...output.args, file]),
    ]

    await new Promise<void>((resolve, reject) => {
      const child = spawn(resolveFfmpegBinary('ffmpeg'), args, { stdio: ['ignore', 'ignore', 'pipe'] })
      let stderr = ''
      const timer = setTimeout(() => child.kill('SIGKILL'), EXTRACTION_TIMEOUT_MS)

      child.stderr.on('data', (data: Buffer) => { stderr = (stderr + data.toString()).slice(-2000) })
      child.on('error', (error) => { clearTimeout(timer); reject(error) })
      child.on('close', (code, signal) => {
        clearTimeout(timer)
        if (code === 0) {
          resolve()
        } else {
          reject(new Error(`FFmpeg ${signal ? `killed (${signal})` : `exit ${code}`}: ${stderr.trim().split('\n').slice(-2).join(' | ')}`))
        }
      })
    }).catch(async (error) => {
      await fs.promises.rm(work, { recursive: true, force: true })
      log(LogModule.TRANSCODING, LogLevel.INFO, `Embedded subtitles of ${path.basename(input)} could not be read: ${(error as Error).message}`)
      throw new ServiceUnavailableException('The embedded subtitles could not be read.')
    })

    await fs.promises.mkdir(directory, { recursive: true })

    for (const { stream, output, file } of outputs) {
      const text = await fs.promises.readFile(file, 'utf8').catch(() => '')
      const vtt = subtitleTextToVtt(text, output.extension)
      const target = path.join(directory, `${stream.streamIndex}.vtt`)

      await fs.promises.writeFile(`${target}.part`, vtt)
      await fs.promises.rename(`${target}.part`, target)
    }

    await fs.promises.rm(work, { recursive: true, force: true })
    log(LogModule.TRANSCODING, LogLevel.DEBUG, `Read ${streams.length} embedded subtitle tracks of ${path.basename(input)} in ${Date.now() - startedAt} ms`)
  }
}
