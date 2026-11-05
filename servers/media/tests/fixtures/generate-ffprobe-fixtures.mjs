#!/usr/bin/env node
/*
  Writes the video fixtures only ffprobe can tell apart (HDR10, HLG, AV1, several audio and
  subtitle tracks), then captures ffprobe's report on every file in video/ into video/ffprobe/,
  which the provider's unit tests normalize without spawning anything.

    node servers/media/tests/fixtures/generate-ffprobe-fixtures.mjs            # both steps
    node servers/media/tests/fixtures/generate-ffprobe-fixtures.mjs --capture  # captures only

  Uses the build `pnpm --filter @cardinalapps/media-server ffmpeg:fetch` downloads, unless
  FFMPEG_BIN and FFPROBE_BIN say otherwise. All audio is silent.
*/

import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const VIDEO_DIR = path.join(HERE, 'video')
const CAPTURE_DIR = path.join(VIDEO_DIR, 'ffprobe')
const BIN_DIR = path.resolve(HERE, '../../bin/ffmpeg', `${process.platform}-${process.arch}`)

const FFMPEG = process.env.FFMPEG_BIN || path.join(BIN_DIR, 'ffmpeg')
const FFPROBE = process.env.FFPROBE_BIN || path.join(BIN_DIR, 'ffprobe')

// Must match FFPROBE_ARGS and extradataArgs() in src/modules/video/providers/ffprobe-probe.provider.ts
const FFPROBE_ARGS = ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', '-show_chapters']

const VIDEO_EXTENSIONS = new Set(['.mkv', '.mp4', '.m4v', '.mov', '.webm', '.avi', '.ts', '.vob'])
const MAX_BYTES = 100 * 1024

const captureOnly = process.argv.includes('--capture')

for (const binary of [FFMPEG, FFPROBE]) {
  if (!fs.existsSync(binary)) {
    console.error(`${binary} not found. Run \`pnpm --filter @cardinalapps/media-server ffmpeg:fetch\`, or set FFMPEG_BIN and FFPROBE_BIN.`)
    process.exit(1)
  }
}

function ffmpeg(args) {
  // SVT_LOG=1 keeps SVT-AV1 to errors; it logs its banner to stderr on its own otherwise
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', ...args], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, SVT_LOG: '1' },
  })
}

function ffprobe(args) {
  return JSON.parse(execFileSync(FFPROBE, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }))
}

const picture = ['-f', 'lavfi', '-i', 'testsrc=size=128x96:rate=10:duration=1']
const silence = (layout) => ['-f', 'lavfi', '-i', `anullsrc=r=48000:cl=${layout}`]

/*
  The encoder takes its colour description from the frames, not from -color_trc, and the lavfi
  source has none, so setparams stamps it on before the 10-bit conversion.
*/
const colour = (transfer) => `setparams=color_primaries=bt2020:color_trc=${transfer}:colorspace=bt2020nc,format=yuv420p10le`

const masterDisplay = 'G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1)'

function writeFixtures() {
  // HEVC Main 10 in an hvc1-tagged MP4, PQ transfer with mastering metadata: HDR10
  ffmpeg([
    ...picture, ...silence('stereo'), '-t', '1',
    '-vf', colour('smpte2084'),
    '-c:v', 'libx265', '-preset', 'ultrafast', '-tag:v', 'hvc1',
    '-x265-params', `log-level=error:hdr10=1:master-display=${masterDisplay}:max-cll=1000,400`,
    '-c:a', 'aac', '-b:a', '32k',
    '-movflags', '+faststart',
    path.join(VIDEO_DIR, 'hdr10.mp4'),
  ])

  // HEVC Main 10 in Matroska with the HLG transfer
  ffmpeg([
    ...picture, ...silence('stereo'), '-t', '1',
    '-vf', colour('arib-std-b67'),
    '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', 'log-level=error',
    '-c:a', 'libopus', '-b:a', '24k',
    path.join(VIDEO_DIR, 'hlg.mkv'),
  ])

  // AV1 from SVT-AV1 in an MP4, so the av1C record reaches the codec string
  ffmpeg([
    ...picture, ...silence('stereo'), '-t', '1',
    '-c:v', 'libsvtav1', '-preset', '12', '-pix_fmt', 'yuv420p',
    '-c:a', 'libopus', '-b:a', '24k',
    '-movflags', '+faststart',
    path.join(VIDEO_DIR, 'av1.mp4'),
  ])

  /*
    Two audio tracks (a default English stereo AAC and a French 5.1 AC-3), a forced and a
    hearing-impaired subtitle, and Matroska chapters.
  */
  ffmpeg([
    ...picture, ...silence('stereo'), ...silence('5.1'),
    '-i', path.join(VIDEO_DIR, 'sample.srt'), '-i', path.join(VIDEO_DIR, 'sample.srt'),
    '-i', path.join(VIDEO_DIR, 'chapters.ffmetadata'),
    '-t', '1',
    '-map', '0', '-map', '1', '-map', '2', '-map', '3', '-map', '4', '-map_chapters', '5',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a:0', 'aac', '-b:a:0', '32k', '-c:a:1', 'ac3', '-b:a:1', '96k',
    '-c:s', 'srt',
    '-metadata:s:a:0', 'language=eng', '-metadata:s:a:0', 'title=English Stereo',
    '-metadata:s:a:1', 'language=fre', '-metadata:s:a:1', 'title=French 5.1',
    '-metadata:s:s:0', 'language=eng', '-metadata:s:s:0', 'title=Forced',
    '-metadata:s:s:1', 'language=eng', '-metadata:s:s:1', 'title=English SDH',
    '-disposition:a:0', 'default', '-disposition:a:1', '0',
    '-disposition:s:0', 'forced', '-disposition:s:1', 'hearing_impaired',
    '-metadata', 'title=Fixture Tracks',
    path.join(VIDEO_DIR, 'multi-track.mkv'),
  ])

  // The legacy containers the header readers cannot open: MPEG-4 Part 2 + MP3 in AVI, H.264 + AAC in MPEG-TS
  ffmpeg([
    ...picture, ...silence('stereo'), '-t', '1',
    '-c:v', 'mpeg4', '-q:v', '10', '-c:a', 'libmp3lame', '-b:a', '32k',
    path.join(VIDEO_DIR, 'legacy.avi'),
  ])

  ffmpeg([
    ...picture, ...silence('stereo'), '-t', '1',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '32k',
    path.join(VIDEO_DIR, 'legacy.ts'),
  ])

  // A standalone DVD VOB: MPEG-2 video + MP2 in an MPEG program stream
  ffmpeg([
    ...picture, ...silence('stereo'), '-t', '1',
    '-c:v', 'mpeg2video', '-q:v', '10', '-c:a', 'mp2', '-b:a', '64k',
    '-f', 'vob', path.join(VIDEO_DIR, 'legacy.vob'),
  ])
}

/*
  One capture per fixture, the same two reports the provider asks for: the whole file, then the
  primary video stream's codec configuration record, merged into that stream as `extradata`.
*/
function capture(name) {
  const file = path.join(VIDEO_DIR, name)
  const report = ffprobe([...FFPROBE_ARGS, file])

  delete report.format.filename

  const primary = report.streams.find((stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic)

  if (primary?.extradata_size) {
    const [withData] = ffprobe([
      '-v', 'error', '-print_format', 'json', '-show_data',
      '-select_streams', String(primary.index), '-show_entries', 'stream=extradata', file,
    ]).streams

    primary.extradata = withData?.extradata
  }

  fs.writeFileSync(path.join(CAPTURE_DIR, `${name}.json`), `${JSON.stringify(report, null, 2)}\n`)
}

if (!captureOnly) {
  writeFixtures()
}

fs.mkdirSync(CAPTURE_DIR, { recursive: true })

let failed = false

for (const name of fs.readdirSync(VIDEO_DIR).sort()) {
  if (!VIDEO_EXTENSIONS.has(path.extname(name))) {
    continue
  }

  capture(name)

  const bytes = fs.statSync(path.join(VIDEO_DIR, name)).size
  const over = bytes > MAX_BYTES
  failed ||= over
  console.log(`${over ? 'TOO BIG' : '     ok'}  ${String(bytes).padStart(7)}  ${name}`)
}

if (failed) {
  console.error(`\nAt least one fixture is over ${MAX_BYTES} bytes.`)
  process.exit(1)
}
