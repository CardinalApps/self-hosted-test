import { execFile } from 'child_process'

import { resolveFfmpegBinary } from '../../../utils/ffmpeg'

export type VideoProbe = {
  codec?: string,
  width?: number,
  height?: number,
  frameRate?: number,
  transfer?: string,
  dolbyVision?: { profile: number, level: number, compatibility: number },
  bitRate?: number,
  durationSeconds?: number,
}

function parseRate(rate?: string): number | undefined {
  if (!rate || !rate.includes('/')) {
    return undefined
  }
  const [numerator, denominator] = rate.split('/').map(Number)
  return denominator ? numerator / denominator : undefined
}

/**
 * The facts of the first video stream that the index doesn't keep, Dolby Vision's profile first.
 * Empty when ffprobe can't be run or can't read the file.
 */
export function probeVideo(absolutePath: string): Promise<VideoProbe> {
  return new Promise((resolve) => {
    const entries = 'stream=codec_name,width,height,avg_frame_rate,r_frame_rate,color_transfer'
      + ':stream_side_data=dv_profile,dv_level,dv_bl_signal_compatibility_id'
      + ':format=bit_rate,duration'
    const args = ['-v', 'error', '-select_streams', 'v:0', '-show_entries', entries, '-of', 'json', absolutePath]

    execFile(resolveFfmpegBinary('ffprobe'), args, { timeout: 15_000 }, (error, stdout) => {
      if (error) {
        return resolve({})
      }

      try {
        const json = JSON.parse(String(stdout))
        const stream = json.streams?.[0] ?? {}
        const dovi = (stream.side_data_list ?? []).find((side) => side.dv_profile !== undefined)

        resolve({
          codec: stream.codec_name,
          width: stream.width,
          height: stream.height,
          frameRate: parseRate(stream.avg_frame_rate) ?? parseRate(stream.r_frame_rate),
          transfer: stream.color_transfer,
          dolbyVision: dovi ? { profile: dovi.dv_profile, level: dovi.dv_level, compatibility: dovi.dv_bl_signal_compatibility_id } : undefined,
          bitRate: json.format?.bit_rate ? Number(json.format.bit_rate) : undefined,
          durationSeconds: json.format?.duration ? Number(json.format.duration) : undefined,
        })
      } catch {
        resolve({})
      }
    })
  })
}
