#!/usr/bin/env node
/*
  Regenerates servers/media/tests/fixtures/music-formats/* and music-releases/* with the ffmpeg that
  `pnpm --filter @cardinalapps/media-server ffmpeg:fetch` downloads.
  Run from anywhere: node servers/media/tests/fixtures/generate-music-format-fixtures.mjs
*/

import { execFileSync } from 'child_process'
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, 'music-formats')
const releasesDir = join(here, 'music-releases')
const ffmpeg = process.env.FFMPEG_BIN || resolve(here, '../../bin/ffmpeg', `${process.platform}-${process.arch}`, 'ffmpeg')

if (!existsSync(ffmpeg)) {
  console.error(`ffmpeg not found at ${ffmpeg}. Set FFMPEG_BIN to override.`)
  process.exit(1)
}

rmSync(outDir, { recursive: true, force: true })
rmSync(releasesDir, { recursive: true, force: true })

const audio = ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-ac', '1', '-ar', '22050']

// One second of tone with the given tags, at the given path below outDir (or another root).
function track(relativePath, codec, tags, root = outDir) {
  const target = join(root, relativePath)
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

// Albums whose tracks disagree on the artist, carry disc subtitles, or share a name with another album
const release = (relativePath, tags) => track(relativePath, mp3, tags, releasesDir)

release('Soundtracks/Spy Film/01 Theme.mp3', {
  artist: 'Mock Composer feat. Mock Singer', album: 'Spy Film', title: 'Theme', track: '1', date: '2015',
})
release('Soundtracks/Spy Film/02 Chase.mp3', {
  artist: 'Mock Composer', album: 'Spy Film', title: 'Chase', track: '2', date: '2015',
})
release('Soundtracks/Spy Film/03 Finale.mp3', {
  artist: 'Mock Composer', album: 'Spy Film', title: 'Finale', track: '3', date: '2015',
})

release('Soundtracks/Party Mix/01 Opener.mp3', { artist: 'Band One', album: 'Party Mix', title: 'Opener', track: '1', date: '2010' })
release('Soundtracks/Party Mix/02 Middle.mp3', { artist: 'Band Two', album: 'Party Mix', title: 'Middle', track: '2', date: '2010' })
release('Soundtracks/Party Mix/03 Closer.mp3', { artist: 'Band Three', album: 'Party Mix', title: 'Closer', track: '3', date: '2010' })

const coldDistance = { artist: 'Mock Band', album_artist: 'Mock Band', date: '2017', track: '1' }
release('Mock Band/Cold Distance (Anniversary Edition)/Disc 1 - Cold Distance/01 Leaders.mp3', {
  ...coldDistance, album: 'Cold Distance', title: 'Leaders', disc: '1/3',
})
release('Mock Band/Cold Distance (Anniversary Edition)/Disc 2 - B-Sides/01 Unfurl.mp3', {
  ...coldDistance, album: 'Cold Distance - B-Sides & Extras', title: 'Unfurl', disc: '2/3',
})
release('Mock Band/Cold Distance (Anniversary Edition)/Disc 3 - Live/01 Leaders (Live).mp3', {
  ...coldDistance, album: 'Cold Distance - Live in Plovdiv', title: 'Leaders (Live)', disc: '3/3',
})

release('Mock Band/Long Album/Dawn to Dusk/01 Tonight.mp3', {
  artist: 'Mock Band', album: 'Long Album: Dawn to Dusk', title: 'Tonight', track: '1', disc: '1/2', date: '1995',
})
release('Mock Band/Long Album/Twilight to Starlight/01 Starlight.mp3', {
  artist: 'Mock Band', album: 'Long Album: Twilight to Starlight', title: 'Starlight', track: '1', disc: '2/2', date: '1995',
})

release('Mock Band/Dreaming/01 Intro.mp3', { artist: 'Mock Band', album: 'Dreaming (Disc One)', title: 'Intro', track: '1' })
release('Mock Band/Dreaming/02 Outro.mp3', { artist: 'Mock Band', album: 'Dreaming (Disc Two)', title: 'Outro', track: '1' })

release('Mock Band/Everything Wrong/01 Wrong.mp3', { artist: 'Mock Band', album: 'Everything Is Wrong', title: 'Wrong', track: '1' })
release('Mock Band/Everything Wrong/02 Underwater.mp3', {
  artist: 'Mock Band', album: 'Underwaters 1-5', title: 'Underwater', track: '1',
})

release('Mock Band/Greatest Hits/01 Hit.mp3', {
  artist: 'Mock Band', album: 'Greatest Hits', title: 'Hit', track: '1', disc: '1/2', date: '2000',
})
release('Mock Band/Greatest Hits Vol. 2/01 Second Hit.mp3', {
  artist: 'Mock Band', album: 'Greatest Hits Vol. 2', title: 'Second Hit', track: '1', disc: '2/2', date: '2000',
})

release('Mock Band/[2007] Mock Band/01 Demo.mp3', {
  artist: 'Mock Band', album_artist: 'Mock Band', album: 'Mock Band', title: 'Demo', track: '1', date: '2007',
})
release('Mock Band/[2018] Mock Band/01 Comeback.mp3', {
  artist: 'Mock Band', album_artist: 'Mock Band', album: 'Mock Band', title: 'Comeback', track: '1', date: '2018',
})
