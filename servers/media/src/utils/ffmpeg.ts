import * as fs from 'fs'
import * as path from 'path'
import { execFile } from 'child_process'

import { envVar, ENV_VAR, isPackagedBinary } from './env'
import { log, LogLevel, LogModule } from './logging'

export type FfmpegBinary = 'ffmpeg' | 'ffprobe'

const USER_OVERRIDES: Record<FfmpegBinary, ENV_VAR> = {
  ffmpeg: 'FFMPEG_PATH',
  ffprobe: 'FFPROBE_PATH',
}

const BUNDLED_OVERRIDES: Record<FfmpegBinary, ENV_VAR> = {
  ffmpeg: 'FFMPEG_BIN',
  ffprobe: 'FFPROBE_BIN',
}

const resolved: Partial<Record<FfmpegBinary, string>> = {}
const availability: Partial<Record<FfmpegBinary, Promise<boolean>>> = {}

/*
  The copy `scripts/ffmpeg.mjs fetch` puts in the package's gitignored bin/ folder. The same
  relative path works from src/ under ts-jest and from dist/ under `nest start`.
*/
function devCopy(binary: FfmpegBinary): string {
  return path.resolve(__dirname, '../../bin/ffmpeg', `${process.platform}-${process.arch}`, binary)
}

/**
 * Where to find ffmpeg or ffprobe, first match wins: the user's FFMPEG_PATH / FFPROBE_PATH, the
 * FFMPEG_BIN / FFPROBE_BIN the Docker image sets, the copy shipped next to the packaged
 * executable (yao-pkg cannot spawn a binary out of its snapshot), the development download, and
 * finally whatever the PATH holds.
 */
export function resolveFfmpegBinary(binary: FfmpegBinary): string {
  if (resolved[binary]) {
    return resolved[binary]
  }

  const candidates = [
    envVar(USER_OVERRIDES[binary], null) as string | null,
    envVar(BUNDLED_OVERRIDES[binary], null) as string | null,
    isPackagedBinary() ? path.join(path.dirname(process.execPath), binary) : null,
    devCopy(binary),
  ]

  const found = candidates.find((candidate) => typeof candidate === 'string' && candidate && fs.existsSync(candidate))

  resolved[binary] = found ?? binary

  return resolved[binary]
}

/**
 * Whether the binary resolves and actually runs. Answered once per process: installing ffmpeg
 * needs a restart to be noticed, like every other environment change.
 */
export function isFfmpegBinaryAvailable(binary: FfmpegBinary): Promise<boolean> {
  if (!availability[binary]) {
    availability[binary] = new Promise((resolve) => {
      const command = resolveFfmpegBinary(binary)

      execFile(command, ['-hide_banner', '-version'], { timeout: 10000 }, (error, stdout) => {
        if (error) {
          log(LogModule.TRANSCODING, LogLevel.INFO, `${binary} is not available (${command}): ${error.message}`)
          return resolve(false)
        }

        log(LogModule.TRANSCODING, LogLevel.DEBUG, `Using ${command}: ${String(stdout).split('\n')[0]}`)
        resolve(true)
      })
    })
  }

  return availability[binary]
}
