#!/usr/bin/env node
/*
  Regenerates servers/media/tests/fixtures/music-formats/* with the ffmpeg that
  `pnpm --filter @cardinalapps/media-server ffmpeg:fetch` downloads.
  Run from anywhere: node servers/media/tests/fixtures/generate-music-format-fixtures.mjs
*/

import { execFileSync } from 'child_process'
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, 'music-formats')
const ffmpeg = process.env.FFMPEG_BIN || resolve(here, '../../bin/ffmpeg', `${process.platform}-${process.arch}`, 'ffmpeg')

if (!existsSync(ffmpeg)) {
  console.error(`ffmpeg not found at ${ffmpeg}. Set FFMPEG_BIN to override.`)
  process.exit(1)
}

rmSync(outDir, { recursive: true, force: true })

const audio = ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-ac', '1', '-ar', '22050']

// One second of tone with the given tags, at the given path below outDir.
function track(relativePath, codec, tags) {
  const target = join(outDir, relativePath)
  const metadata = Object.entries(tags).flatMap(([key, value]) => ['-metadata', `${key}=${value}`])

  mkdirSync(dirname(target), { recursive: true })
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', ...audio, ...codec, ...metadata, target], { stdio: 'inherit' })
}

const mp3 = ['-c:a', 'libmp3lame', '-b:a', '32k', '-id3v2_version', '3']

// A double album whose album tag carries the disc, three ways
track('Mock Band/Double Album (Disc 1)/01 First Song.mp3', mp3, {
  artist: 'Mock Band', album: 'Double Album (CD1)', title: 'First Song', track: '1',
})
track('Mock Band/Double Album (Disc 2)/01 Second Song.mp3', mp3, {
  artist: 'Mock Band', album: 'Double Album (Disc 2)', title: 'Second Song', track: '1', disc: '2/3',
})
track('Mock Band/Double Album (Disc 3)/01 Third Song.mp3', mp3, {
  artist: 'Mock Band', album: 'Double Album - Disc 3', title: 'Third Song', track: '1',
})

// The ASF muxer writes the key as given, and taggers only read the capitalized `Title` attribute
track('Mock Band/Windows Album/01 Legacy Song.wma', ['-c:a', 'wmav2', '-b:a', '32k'], {
  artist: 'Mock Band', album: 'Windows Album', Title: 'Legacy Song', track: '1',
})

// Copies a NAS recycle bin and a macOS resource fork keep, which are never indexed
mkdirSync(join(outDir, '#recycle/Mock Band/Windows Album'), { recursive: true })
copyFileSync(
  join(outDir, 'Mock Band/Windows Album/01 Legacy Song.wma'),
  join(outDir, '#recycle/Mock Band/Windows Album/01 Legacy Song.wma'),
)
writeFileSync(join(outDir, 'Mock Band/Windows Album/._01 Legacy Song.wma'), 'resource fork')
