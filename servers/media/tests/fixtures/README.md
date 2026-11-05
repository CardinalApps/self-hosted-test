# Test fixtures

Tiny synthetic media files used by integration and end-to-end tests. They are
not real content — just minimum-valid containers for the indexer's probe step
to ingest.

## Layout

```
music/   — existing MP3 fixtures (artist/release/track tree)
music-formats/ — a double album whose album tag carries the disc, a WMA
           file, and a recycle-bin copy and resource fork that are never indexed
           (generate-music-format-fixtures.mjs)
movies/  — every movie folder rule, good and bad: movie folders, a loose file,
           editions, parts, versions across grouping folders, brace id tags, a
           bracketed year, a name with no year, an extras folder with a feature
           beside it and one without, plus poster/backdrop/folder/fanart art and
           .en.srt / .en.forced.srt sidecars
tv/      — every TV folder rule: season folders, Specials, a multi-episode file,
           episodes with no season folder, a season folder the file disagrees
           with, show extras and season extras, a file with no episode marker, a
           file at the library root, and show/season/episode artwork
video/   — probe fixtures for the shared video core: one container per code
           path, plus the subtitle files the SRT/ASS converters read
photos/  — three photos: two bare files in mixed formats (jpg + png) and one
           jpg carrying Exif device, date and GPS tags
empty/   — empty directory (kept by .gitkeep) for "library with no media" tests
```

## Sizes

Every file is well under 100 KB. The MP4s are 1.8 KB (1 second of black at
128x96, libx264-encoded); the photos are ~250 B each (64x48 solid color), or
760 B for the Exif-tagged one. That's small enough to commit, large enough to
look like real media to the indexer probe.

## Consumers

- `servers/media/tests/integration/*` — Jest integration tests that point a
  library at one of these dirs.
- `apps/admin-web/e2e/tests/libraries/*` — Playwright specs that create a
  library via `seedLibrary({ paths: [fixturePath('music')] })` etc.
- `apps/admin-web/e2e/tests/indexing/*` — exercises the indexing pipeline
  against `music/` for the quick-scan path; `empty/` for the no-media path.

## Regenerating the cinema fixtures

`movies/` and `tv/` are generated, never hand-edited:

```sh
node servers/media/tests/fixtures/generate-cinema-fixtures.mjs
```

Every entry maps to a ✅ or ❌ case in the movies and TV folder rules, so adding
a rule means adding a line to the script's `MOVIES` or `TV` list. The integration
specs in `tests/integration/cinema/` assert on the exact counts these produce.

The same script builds a browsable sample library with real, watchable files:

```sh
node servers/media/tests/fixtures/generate-cinema-fixtures.mjs --out ~/cardinal-sample --playable
```

`--out <dir>` writes `<dir>/movies` and `<dir>/tv` instead of the fixtures
directory, and `--playable` swaps the one-second 128x96 clips for ten seconds of
640x360 moving picture with a tone (a few MB in total). Point `MOVIES_DIR` and
`TV_DIR` at those two folders to walk the Cinema app in a browser.

## Regenerating

If a fixture is lost or corrupted:

```sh
pnpm --filter @cardinalapps/media-server ffmpeg:fetch
FFMPEG=servers/media/bin/ffmpeg/linux-x64/ffmpeg
$FFMPEG -f lavfi -i color=c=black:s=128x96:d=1:r=10 -pix_fmt yuv420p \
  'servers/media/tests/fixtures/movies/Sample Movie (2020)/Sample Movie (2020).mp4' -y
# (same shape for the other MP4 entries)

$FFMPEG -f lavfi -i color=c=red:s=64x48:d=1 -frames:v 1 \
  servers/media/tests/fixtures/photos/2024-01-01.jpg -y
$FFMPEG -f lavfi -i color=c=blue:s=64x48:d=1 -frames:v 1 \
  servers/media/tests/fixtures/photos/2024-02-15.png -y
```

The Exif/GPS photo is written with sharp, so it has to run from inside
`servers/media` where sharp resolves:

```sh
cd servers/media && node -e "
require('sharp')({ create: { width: 64, height: 48, channels: 3, background: { r: 0, g: 128, b: 0 } } })
  .jpeg({ quality: 60 })
  .withExif({
    IFD0: { Make: 'Cardinal', Model: 'Test Camera', Orientation: '1' },
    IFD2: { DateTimeOriginal: '2024:03:10 14:22:35', CreateDate: '2024:03:10 14:22:35', ExifImageWidth: '64', ExifImageHeight: '48' },
    IFD3: {
      GPSLatitudeRef: 'N', GPSLatitude: '48/1 51/1 2952/100',
      GPSLongitudeRef: 'E', GPSLongitude: '2/1 17/1 2856/100',
      GPSAltitudeRef: '0', GPSAltitude: '35/1',
      GPSDateStamp: '2024:03:10', GPSTimeStamp: '14/1 22/1 35/1',
    },
  })
  .toFile('tests/fixtures/photos/2024-03-10-gps.jpg')
"
```

The photo integration specs assert on those exact tag values (Paris, 2024-03-10,
"Cardinal"/"Test Camera"), so regenerating it with different values will fail
`tests/integration/photos/photo-indexing.spec.ts`.

## video/

Probe and streaming fixtures for `servers/media/src/modules/video`. Each one
exists for a specific branch of the header readers, so replacing one with a
different shape will fail the reader specs.

| File | Size | Why it exists |
|---|---|---|
| `tagged.mkv` | 13.5 KB | Matroska with a Title, file-level `IMDB`/`GENRE` tags, an `eng` audio track named "English Stereo", a forced `eng` SRT track and an attached `cover.jpg` |
| `tagged.webm` | 13.1 KB | The same EBML walk with DocType `webm`, VP9 + Opus |
| `itunes.mp4` | 14.1 KB | MP4 with the iTunes atoms `©nam ©day ©gen desc tvsh tvsn tves stik` and a `covr` picture, moov first |
| `video-only.mp4` | 3.9 KB | No audio track, so only the MP4 track reader can produce a duration |
| `chapters.mp4` | 14.3 KB | Two chapters, written by ffmpeg both as a Nero `chpl` box and as a `tref/chap` text track, so one file covers both chapter readers |
| `chapters.ffmetadata` | 127 B | The chapter list `-map_chapters` reads; kept so the fixture is reproducible |
| `trailing-moov.mp4` | 13.6 KB | No `+faststart`, so `moov` sits behind `mdat` |
| `rotated.mov` | 13.6 KB | QuickTime major brand `qt  ` with a 90 degree clockwise display matrix |
| `cover.jpg` | 241 B | The source of the MKV attachment; the spec compares the two byte for byte |
| `sample.srt` | 106 B | SubRip input for the WebVTT converter |
| `sample.ass` | 349 B | ASS input, including an override tag and a `\N` line break |
| `hdr10.mp4` | 10.5 KB | HEVC Main 10 in an `hvc1` MP4 with the PQ transfer and HDR10 mastering metadata |
| `hlg.mkv` | 7.2 KB | HEVC Main 10 in Matroska with the HLG transfer |
| `av1.mp4` | 4.4 KB | AV1 from SVT-AV1, so the `av1C` record reaches the codec string |
| `multi-track.mkv` | 17.3 KB | A default English stereo AAC track, a French 5.1 AC-3 track, a forced and a hearing-impaired subtitle, and Matroska chapters |
| `ffprobe/*.json` | | ffprobe's report on each video above, which the ffprobe provider's unit tests normalize without spawning ffprobe |

### Regenerating the cinema fixtures

`movies/` and `tv/` are generated, never hand-edited:

```sh
node servers/media/tests/fixtures/generate-cinema-fixtures.mjs
```

Every entry maps to a ✅ or ❌ case in the movies and TV folder rules, so adding
a rule means adding a line to the script's `MOVIES` or `TV` list. The integration
specs in `tests/integration/cinema/` assert on the exact counts these produce.

The same script builds a browsable sample library with real, watchable files:

```sh
node servers/media/tests/fixtures/generate-cinema-fixtures.mjs --out ~/cardinal-sample --playable
```

`--out <dir>` writes `<dir>/movies` and `<dir>/tv` instead of the fixtures
directory, and `--playable` swaps the one-second 128x96 clips for ten seconds of
640x360 moving picture with a tone (a few MB in total). Point `MOVIES_DIR` and
`TV_DIR` at those two folders to walk the Cinema app in a browser.

## Regenerating

```sh
node servers/media/tests/fixtures/generate-video-fixtures.mjs
```

The script writes every file above with the FFmpeg build that
`pnpm --filter @cardinalapps/media-server ffmpeg:fetch` downloads (`FFMPEG_BIN`
overrides the path) and fails if any of them exceeds 100 KB.

The last four videos and the `ffprobe/` reports come from a second script, so the
files above never have to be re-encoded to add one (all of its audio is silent):

```sh
node servers/media/tests/fixtures/generate-ffprobe-fixtures.mjs            # videos and reports
node servers/media/tests/fixtures/generate-ffprobe-fixtures.mjs --capture  # reports only
```

Re-run it with `--capture` whenever a video fixture changes or the FFmpeg pin in
`servers/media/scripts/ffmpeg-build.json` moves. The encoder takes its colour
description from the frames rather than from `-color_trc`, which is why the HDR
fixtures stamp it on with a `setparams` filter.

Two things about the first script are not obvious:

- ffmpeg only accepts `-display_rotation` as an *input* option and counts
  counter-clockwise, so `rotated.mov` is a stream copy of `trailing-moov.mp4`
  with `-display_rotation -90`. `-metadata:s:v rotate=90` writes no matrix at
  all in ffmpeg 7.
- The MKV needs more than a title before ffmpeg emits a `Tags` element, which
  is why `IMDB` and `GENRE` are there.
- `chapters.mp4` carries a `title` for the same reason: ffmpeg writes `chpl`
  only inside a `udta` box, and it writes no `udta` when there is no metadata.
