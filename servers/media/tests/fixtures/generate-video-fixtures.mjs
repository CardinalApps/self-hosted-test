#!/usr/bin/env node
/*
  Regenerates servers/media/tests/fixtures/video/* with the ffmpeg that
  `pnpm --filter @cardinalapps/media-server ffmpeg:fetch` downloads.
  Run from anywhere: node servers/media/tests/fixtures/generate-video-fixtures.mjs
*/

import { execFileSync } from 'child_process'
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, 'video')
const ffmpeg = process.env.FFMPEG_BIN || resolve(here, '../../bin/ffmpeg', `${process.platform}-${process.arch}`, 'ffmpeg')

const MAX_BYTES = 100 * 1024

// Runs ffmpeg with the given arguments, failing loudly on a non-zero exit.
function run(args) {
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] })
}

if (!existsSync(ffmpeg)) {
  console.error(`ffmpeg not found at ${ffmpeg}. Set FFMPEG_BIN to override.`)
  process.exit(1)
}

mkdirSync(outDir, { recursive: true })

const srt = [
  '1',
  '00:00:00,100 --> 00:00:00,900',
  'Hello world',
  '',
  '2',
  '00:00:01,000 --> 00:00:01,500',
  'Second cue',
  'with a line break',
  '',
].join('\n')

const ass = [
  '[Script Info]',
  'ScriptType: v4.00+',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize',
  'Style: Default,Arial,20',
  '',
  '[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  'Dialogue: 0,0:00:00.10,0:00:00.90,Default,,0,0,0,,{\\pos(10,10)}Hello world',
  'Dialogue: 0,0:00:01.00,0:00:01.50,Default,,0,0,0,,Second cue\\Nwith a line break',
  '',
].join('\n')

const chapterMetadata = [
  ';FFMETADATA1',
  '[CHAPTER]',
  'TIMEBASE=1/1000',
  'START=0',
  'END=400',
  'title=Opening',
  '[CHAPTER]',
  'TIMEBASE=1/1000',
  'START=400',
  'END=1000',
  'title=Finale',
  '',
].join('\n')

writeFileSync(join(outDir, 'sample.srt'), srt)
writeFileSync(join(outDir, 'sample.ass'), ass)

// The attachment source, also committed so the MKV attachment can be compared byte for byte.
run(['-f', 'lavfi', '-i', 'color=c=navy:s=64x48:d=1', '-frames:v', '1', join(outDir, 'cover.jpg')])

const video = ['-f', 'lavfi', '-i', 'testsrc=size=128x96:rate=10:duration=1']
const audio = ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1']

// Matroska: file tags, a named eng audio track, a forced eng SRT track, an attached cover.
run([
  ...video, ...audio, '-i', join(outDir, 'sample.srt'),
  '-map', '0', '-map', '1', '-map', '2',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-c:s', 'srt',
  '-metadata', 'title=Fixture Movie',
  '-metadata', 'IMDB=tt1234567',
  '-metadata', 'GENRE=Testing',
  '-metadata:s:a:0', 'language=eng',
  '-metadata:s:a:0', 'title=English Stereo',
  '-metadata:s:s:0', 'language=eng',
  '-disposition:s:0', 'forced',
  '-attach', join(outDir, 'cover.jpg'),
  '-metadata:s:t', 'mimetype=image/jpeg',
  join(outDir, 'tagged.mkv'),
])

// WebM: same EBML walk, DocType webm, VP9 + Opus.
run([
  ...video, ...audio, '-map', '0', '-map', '1',
  '-c:v', 'libvpx-vp9', '-b:v', '50k', '-pix_fmt', 'yuv420p', '-c:a', 'libopus',
  '-metadata', 'title=Fixture Webm',
  join(outDir, 'tagged.webm'),
])

// MP4 with iTunes atoms and a covr picture, moov first.
run([
  ...video, ...audio, '-i', join(outDir, 'cover.jpg'),
  '-map', '0', '-map', '1', '-map', '2',
  '-c:v:0', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
  '-c:v:1', 'copy', '-disposition:v:1', 'attached_pic',
  '-metadata', 'title=Fixture Episode',
  '-metadata', 'show=Fixture Show',
  '-metadata', 'season_number=2',
  '-metadata', 'episode_sort=5',
  '-metadata', 'media_type=10',
  '-metadata', 'date=2021-05-04',
  '-metadata', 'genre=Comedy',
  '-metadata', 'description=A short description',
  '-movflags', '+faststart',
  join(outDir, 'itunes.mp4'),
])

// Video-only MP4: music-metadata cannot derive a duration from this one, the track reader can.
run([
  ...video, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
  join(outDir, 'video-only.mp4'),
])

// No faststart, so moov trails mdat.
run([
  ...video, ...audio, '-map', '0', '-map', '1',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
  join(outDir, 'trailing-moov.mp4'),
])

/*
  Chapters, written two ways at once: ffmpeg's mov muxer emits the Nero chpl box
  and a text chapter track with a tref/chap, so one file covers both readers. The
  chpl only appears when there is other metadata to put a udta box around it.
*/
const chapterFile = join(outDir, 'chapters.ffmetadata')

writeFileSync(chapterFile, chapterMetadata)

run([
  ...video, ...audio, '-i', chapterFile,
  '-map', '0', '-map', '1', '-map_chapters', '2',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
  '-metadata', 'title=Fixture Chapters',
  '-movflags', '+faststart',
  join(outDir, 'chapters.mp4'),
])

/*
  QuickTime brand with a 90 degree clockwise display matrix. ffmpeg only accepts
  -display_rotation as an input option, and it counts counter-clockwise, so the
  rotated fixture is a stream copy of the plain MP4 with -90.
*/
run([
  '-display_rotation', '-90', '-i', join(outDir, 'trailing-moov.mp4'),
  '-c', 'copy', '-movflags', '+faststart',
  join(outDir, 'rotated.mov'),
])

let failed = false

for (const name of readdirSync(outDir).sort()) {
  const bytes = statSync(join(outDir, name)).size
  const over = bytes > MAX_BYTES
  failed ||= over
  console.log(`${over ? 'TOO BIG' : '     ok'}  ${String(bytes).padStart(7)}  ${name}`)
}

if (failed) {
  console.error(`\nAt least one fixture is over ${MAX_BYTES} bytes.`)
  process.exit(1)
}
