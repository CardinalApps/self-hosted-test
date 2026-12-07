#!/usr/bin/env node
/*
  Regenerates the movies/ and tv/ fixture trees. Every ✅ and ❌ case in the
  movies and TV folder rules has a file here, so the integration tests and the
  grammar stay in step with the published guide.

  Usage, from the repo root or anywhere:

    node servers/media/tests/fixtures/generate-cinema-fixtures.mjs
    node servers/media/tests/fixtures/generate-cinema-fixtures.mjs --out /tmp/library --playable

  --out <dir>   write the same tree under <dir>/movies and <dir>/tv instead of
                into the fixtures directory
  --playable    10 seconds of moving picture and tone per file instead of 1
                second at 128x96, for a browsable sample library (a few MB)
  --seconds <n> with --playable, n seconds per file instead of 10 (about 100 KB
                a second). Continue Watching only lists what was watched past
                its first minute, so cinema-web's self-hosted e2e suite uses 75
*/

import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
// The copy `pnpm --filter @cardinalapps/media-server ffmpeg:fetch` downloads, unless FFMPEG_BIN says otherwise
const FFMPEG = process.env.FFMPEG_BIN
  || path.resolve(HERE, '../../bin/ffmpeg', `${process.platform}-${process.arch}`, 'ffmpeg')

const args = process.argv.slice(2)
const playable = args.includes('--playable')
const secondsIndex = args.indexOf('--seconds')
const playableSeconds = secondsIndex === -1 ? 10 : Number(args[secondsIndex + 1])
const outIndex = args.indexOf('--out')
const outDir = outIndex === -1 ? HERE : path.resolve(args[outIndex + 1])

/*
  One entry per file. `video` files are muxed with ffmpeg, `image` files are a
  single frame, `text` files are written as-is.
*/
const MOVIES = [
  // The documented happy path: a movie folder with its file, artwork and subtitles
  'Sample Movie (2020)/Sample Movie (2020).mp4',
  'Sample Movie (2020)/poster.jpg',
  'Sample Movie (2020)/backdrop.jpg',
  'Sample Movie (2020)/Sample Movie (2020).en.srt',
  'Sample Movie (2020)/Sample Movie (2020).en.forced.srt',
  'Sample Movie (2020)/Extras/Trailer - Teaser.mkv',
  'Sample Movie (2020)/Extras/Deleted Scene - Airport.mkv',

  // An edition beside the feature, and the artwork aliases
  'Another Movie (2019)/Another Movie (2019).mp4',
  "Another Movie (2019)/Another Movie (2019) - Director's Cut.mkv",
  'Another Movie (2019)/folder.jpg',
  'Another Movie (2019)/fanart.jpg',

  // A year in square brackets
  'Bracket Year [2018]/Bracket Year [2018].mkv',

  // A title that starts with a number
  '2001 - A Space Odyssey (1968)/2001 - A Space Odyssey (1968).mkv',

  // Brace identifier tags
  'Tagged Movie (2021) {imdb-tt1234567}/Tagged Movie (2021) {imdb-tt1234567}.mkv',

  // No year: indexed, with a name-suspect run log row
  'No Year Movie/No Year Movie.mkv',

  // Two parts of one movie
  'Two Parter (2015)/Two Parter (2015) - Part 1.mkv',
  'Two Parter (2015)/Two Parter (2015) - Part 2.mkv',

  // A movie folder holding a different movie is a grouping folder for that file
  'Frozen (2013)/Frozen (2013).mp4',
  'Frozen (2013)/Frozen II (2019).mp4',

  // The same movie under two grouping folders is one movie with two versions
  'Kids/Grouped Movie (2016)/Grouped Movie (2016) [1080p].mkv',
  '4K/Grouped Movie (2016)/Grouped Movie (2016) [2160p].mkv',

  // An extras folder with no feature beside it does not invent a movie
  'Marvel/Extras/Trailer.mkv',

  // A loose file at the library root
  'Loose Movie (2018).mp4',

  // The same relative path exists under /tv, which must not collide
  'Collide (2020)/Collide (2020).mp4',
]

const TV = [
  // The documented happy path
  'Sample Show/poster.jpg',
  'Sample Show/backdrop.jpg',
  'Sample Show/Season 01/poster.jpg',
  'Sample Show/Season 01/Sample Show - S01E01.mp4',
  'Sample Show/Season 01/Sample Show - S01E01.en.srt',
  'Sample Show/Season 01/Sample Show - S01E02 - Second.mkv',
  'Sample Show/Season 01/Sample Show - S01E02 - Second.jpg',

  // One file holding two episodes
  'Sample Show/Season 01/Sample Show - S01E03-E04 - Two Parter.mkv',

  // Season extras, show extras and specials
  'Sample Show/Season 01/Extras/Featurette - Making Of.mkv',
  'Sample Show/Specials/Sample Show - S00E01 - Holiday.mkv',
  'Sample Show/Extras/Behind the Scenes - Set Tour.mkv',

  // The file wins when the season folder disagrees
  'Sample Show/Season 02/Sample Show - S01E05.mkv',

  // The folder directly above a season folder is always the show
  'Anime/Season 01/S01E01.mkv',

  // Episodes directly in the show folder
  'Flat Show/Flat Show - S02E03 - No Season Folder.mkv',

  // Brace identifier tags on a show folder
  'Tagged Show (2005) {tvdb-73244}/Season 01/S01E01.mkv',

  // No episode marker: unsorted, still attached to the show
  'Unsorted Show/Season 01/Unsorted Show - Episode 5.mkv',

  // A file at the library root has no show
  'loose-at-root.mkv',

  // The same relative path exists under /movies, which must not collide
  'Collide (2020)/Collide (2020).mp4',
]

const VIDEO_EXTENSIONS = new Set(['mp4', 'mkv'])
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png'])

/**
 * A tiny but valid subtitle file, enough for the sidecar listing to find one.
 */
const SUBTITLE_BODY = [
  '1',
  '00:00:00,000 --> 00:00:01,000',
  'Cardinal test subtitle',
  '',
].join('\n')

/**
 * Muxes one video file. The tiny variant is one second of 128x96 test pattern
 * with a tone; the playable variant is ten seconds (or --seconds) at 640x360.
 */
function writeVideo(target) {
  const duration = playable ? playableSeconds : 1
  const size = playable ? '640x360' : '128x96'
  const rate = playable ? 24 : 10
  const source = playable ? 'testsrc2' : 'testsrc'

  execFileSync(FFMPEG, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `${source}=size=${size}:rate=${rate}:duration=${duration}`,
    '-f', 'lavfi', '-i', `sine=frequency=440:duration=${duration}`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-shortest',
    target,
  ])
}

/**
 * Writes one solid-colour frame, small enough to commit.
 */
function writeImage(target) {
  execFileSync(FFMPEG, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'color=c=teal:s=64x48:d=1',
    '-frames:v', '1',
    target,
  ])
}

/**
 * Writes one fixture entry, creating the folders it needs.
 */
function write(root, relativePath) {
  const target = path.join(root, relativePath)
  const extension = path.extname(target).slice(1).toLowerCase()

  fs.mkdirSync(path.dirname(target), { recursive: true })

  if (VIDEO_EXTENSIONS.has(extension)) {
    writeVideo(target)
  } else if (IMAGE_EXTENSIONS.has(extension)) {
    writeImage(target)
  } else {
    fs.writeFileSync(target, SUBTITLE_BODY)
  }
}

if (!(playableSeconds > 0)) {
  console.error('--seconds takes a number of seconds greater than zero.')
  process.exit(1)
}

if (!fs.existsSync(FFMPEG)) {
  console.error(`Could not find ffmpeg at ${FFMPEG}. Run \`pnpm --filter @cardinalapps/media-server ffmpeg:fetch\` or set FFMPEG_BIN.`)
  process.exit(1)
}

for (const [folder, entries] of [['movies', MOVIES], ['tv', TV]]) {
  const root = path.join(outDir, folder)
  for (const entry of entries) {
    write(root, entry)
  }
  console.log(`Wrote ${entries.length} entries to ${root}`)
}
