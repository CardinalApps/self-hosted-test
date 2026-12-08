/* eslint-disable turbo/no-undeclared-env-vars -- tests drive the scanner through real env vars */
import { describe, test, expect, jest, beforeEach, afterEach } from '@jest/globals'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

import { ScannerService } from './scanner.service'
import { MediaType } from '../../utils/media'

/**
 * Builds a ScannerService with stubbed Nest dependencies. The scanner only
 * touches the file system in these tests; none of the injected services are
 * exercised by the music scan.
 */
function makeScanner(): ScannerService {
  return new ScannerService(
    {} as never,
    {} as never,
    { isFromGooglePhotos: () => false } as never,
  )
}

/**
 * Wraps file paths in the minimal shape that the glob stream yields, so tests
 * can simulate the walk returning an arbitrary subset of the files on disk.
 */
function globItems(paths: string[]) {
  return paths.map((p) => ({ fullpath: () => p }))
}

async function* streamOf(items: { fullpath: () => string }[]) {
  for (const item of items) {
    yield item
  }
}

async function* brokenStreamOf(items: { fullpath: () => string }[], error: Error) {
  for (const item of items) {
    yield item
  }
  throw error
}

type GlobItemStream = AsyncIterable<{ fullpath: () => string }>

/**
 * Replaces the scanner's glob stream with a canned one, so tests control
 * exactly which files the walk "finds" regardless of what is on disk.
 */
function mockGlobStream(scanner: ScannerService, stream: GlobItemStream) {
  jest.spyOn(
    scanner as unknown as { createGlobStream: () => GlobItemStream },
    'createGlobStream',
  ).mockReturnValue(stream)
}

describe('ScannerService music scan verification', () => {
  let scanner: ScannerService
  let musicDir: string
  let onFileFound: jest.Mock

  const allFiles = [
    'Artists/Against Me!/[2002] Reinventing Axl Rose/01 - Pints of Guinness Make You Strong.mp3',
    'Artists/Against Me!/[2002] Reinventing Axl Rose/02 - Those Anarcho Punks Are Mysterious.mp3',
    'Artists/50 Cent/[2003] Get Rich or Die Tryin/01 - Intro.mp3',
    'Artists/Coldplay/[2000] Parachutes/01 - Don\'t Panic.flac',
    'Artists/Coldplay/[2000] Parachutes/02 - Shiver.flac',
    'Hits/one hit wonder.m4a',
  ]

  const seed = (relativePaths: string[]) => {
    for (const rel of relativePaths) {
      const abs = path.join(musicDir, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, 'audio')
    }
  }

  const absolute = (rel: string) => path.join(musicDir, rel)

  beforeEach(() => {
    scanner = makeScanner()
    musicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-spec-'))
    process.env.MUSIC_DIR = musicDir
    onFileFound = jest.fn()
    seed(allFiles)
  })

  afterEach(() => {
    delete process.env.MUSIC_DIR
    delete process.env.INDEXING_SCAN_VERIFY_PASSES
    fs.rmSync(musicDir, { recursive: true, force: true })
    jest.restoreAllMocks()
  })

  test('a complete glob walk converges without recovering anything', async () => {
    mockGlobStream(scanner, streamOf(globItems(allFiles.map(absolute))))

    const results = await scanner.scanMusic(onFileFound, new AbortController())

    expect(onFileFound).toHaveBeenCalledTimes(allFiles.length)
    expect(results.verification[MediaType.MUSIC].converged).toBe(true)
    expect(results.verification[MediaType.MUSIC].recoveredFiles).toEqual([])
  })

  test('files silently missing from the glob walk are recovered by verification', async () => {
    // Simulates the SMB failure observed in production: the walk returns a
    // partial listing with no error at all
    const partial = allFiles.filter((rel) => !rel.includes('Coldplay'))
    mockGlobStream(scanner, streamOf(globItems(partial.map(absolute))))

    const results = await scanner.scanMusic(onFileFound, new AbortController())

    const foundPaths = onFileFound.mock.calls.map(([p]) => p)
    for (const rel of allFiles) {
      expect(foundPaths).toContain(absolute(rel))
    }
    expect(onFileFound).toHaveBeenCalledTimes(allFiles.length)
    expect(results.verification[MediaType.MUSIC].converged).toBe(true)
    expect(results.verification[MediaType.MUSIC].recoveredFiles.sort()).toEqual(
      allFiles.filter((rel) => rel.includes('Coldplay')).map(absolute).sort(),
    )
    expect(onFileFound.mock.calls.every(([, type]) => type === MediaType.MUSIC)).toBe(true)
  })

  test('a glob stream error no longer aborts the scan; the remainder is recovered', async () => {
    const first = allFiles.slice(0, 1)
    mockGlobStream(scanner, brokenStreamOf(globItems(first.map(absolute)), new Error('ECONNRESET')))

    const results = await scanner.scanMusic(onFileFound, new AbortController())

    expect(onFileFound).toHaveBeenCalledTimes(allFiles.length)
    expect(results.verification[MediaType.MUSIC].converged).toBe(true)
    expect(results.verification[MediaType.MUSIC].recoveredFiles).toHaveLength(allFiles.length - 1)
  })

  test('verification only recovers supported, non-ignored files', async () => {
    seed([
      'Artists/Coldplay/@eaDir/thumb.mp3',
      'Artists/Coldplay/[2000] Parachutes/cover.jpg',
      'Artists/Coldplay/[2000] Parachutes/notes.txt',
      'Artists/Queen/[1975] A Night at the Opera/01 - Death on Two Legs.MP3',
    ])
    mockGlobStream(scanner, streamOf([]))

    const results = await scanner.scanMusic(onFileFound, new AbortController())

    const foundPaths = onFileFound.mock.calls.map(([p]) => p)
    expect(foundPaths).not.toContain(absolute('Artists/Coldplay/@eaDir/thumb.mp3'))
    expect(foundPaths).not.toContain(absolute('Artists/Coldplay/[2000] Parachutes/cover.jpg'))
    expect(foundPaths).not.toContain(absolute('Artists/Coldplay/[2000] Parachutes/notes.txt'))
    // Extension matching is case-insensitive, like the nocase glob walk
    expect(foundPaths).toContain(absolute('Artists/Queen/[1975] A Night at the Opera/01 - Death on Two Legs.MP3'))
    expect(results.verification[MediaType.MUSIC].converged).toBe(true)
  })

  test('a directory that fails to list once is retried on the next pass', async () => {
    const failingDir = path.join(musicDir, 'Artists', 'Coldplay')
    const realReaddir = fs.promises.readdir
    let failures = 0
    jest.spyOn(fs.promises, 'readdir').mockImplementation(((dir: never, opts: never) => {
      if (String(dir) === failingDir && failures === 0) {
        failures++
        return Promise.reject(Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' }))
      }
      return realReaddir(dir, opts)
    }) as never)
    mockGlobStream(scanner, streamOf([]))

    const results = await scanner.scanMusic(onFileFound, new AbortController())

    expect(onFileFound).toHaveBeenCalledTimes(allFiles.length)
    expect(results.verification[MediaType.MUSIC].converged).toBe(true)
    expect(results.verification[MediaType.MUSIC].unreadableDirs).toEqual([])
  })

  test('a directory that never lists is reported and caps the passes', async () => {
    process.env.INDEXING_SCAN_VERIFY_PASSES = '3'
    const failingDir = path.join(musicDir, 'Artists', 'Coldplay')
    const realReaddir = fs.promises.readdir
    jest.spyOn(fs.promises, 'readdir').mockImplementation(((dir: never, opts: never) => {
      if (String(dir) === failingDir) {
        return Promise.reject(Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' }))
      }
      return realReaddir(dir, opts)
    }) as never)
    mockGlobStream(scanner, streamOf([]))

    const results = await scanner.scanMusic(onFileFound, new AbortController())

    expect(results.verification[MediaType.MUSIC].converged).toBe(false)
    expect(results.verification[MediaType.MUSIC].unreadableDirs).toEqual([failingDir])
    expect(results.verification[MediaType.MUSIC].passes).toBe(3)
    // Everything outside the unreadable directory is still found
    const foundPaths = onFileFound.mock.calls.map(([p]) => p)
    for (const rel of allFiles.filter((r) => !r.includes('Coldplay'))) {
      expect(foundPaths).toContain(absolute(rel))
    }
  })

  test('an aborted scan skips verification', async () => {
    const abortController = new AbortController()
    abortController.abort()
    mockGlobStream(scanner, streamOf([]))

    const results = await scanner.scanMusic(onFileFound, abortController)

    expect(results.verification?.[MediaType.MUSIC]).toBeUndefined()
  })
})

describe('ScannerService TV scan', () => {
  let scanner: ScannerService
  let tvDir: string
  let onFileFound: jest.Mock

  const pack = 'Mr. Bean/Mr.Bean.Complete.Collection.H264.AC3.DD.Will1869'
  const films = [
    `${pack}/Movies/Bean.The.Movie.1997.1080p.BluRay.H264.AC3.DD5.1.mp4`,
    `${pack}/Movies/Mr..Bean's.Holiday.2007.1080p.BluRay.H264.AC3.DD5.1.mp4`,
  ]
  const tv = [
    `${pack}/S01/S01E01.mp4`,
    `${pack}/Extras/Blind Date.mp4`,
    'Show Name/Season 01/Show Name - Episode 5.mkv',
  ]

  const absolute = (rel: string) => path.join(tvDir, rel)

  beforeEach(() => {
    scanner = makeScanner()
    tvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-spec-'))
    process.env.TV_DIR = tvDir
    onFileFound = jest.fn()

    for (const rel of [...films, ...tv]) {
      fs.mkdirSync(path.dirname(absolute(rel)), { recursive: true })
      fs.writeFileSync(absolute(rel), 'video')
    }
  })

  afterEach(() => {
    delete process.env.TV_DIR
    fs.rmSync(tvDir, { recursive: true, force: true })
    jest.restoreAllMocks()
  })

  test('films in a movies folder inside a show are not found by the walk', async () => {
    mockGlobStream(scanner, streamOf(globItems([...films, ...tv].map(absolute))))

    const results = await scanner.scanTv(onFileFound, new AbortController())

    expect(onFileFound.mock.calls.map(([p]) => p).sort()).toEqual(tv.map(absolute).sort())
    expect(results.foundTV.sort()).toEqual(tv.map(absolute).sort())
    expect(results.verification[MediaType.TV].recoveredFiles).toEqual([])
  })

  test('nor recovered by verification', async () => {
    mockGlobStream(scanner, streamOf([]))

    const results = await scanner.scanTv(onFileFound, new AbortController())

    expect(onFileFound.mock.calls.map(([p]) => p).sort()).toEqual(tv.map(absolute).sort())
    expect(results.verification[MediaType.TV].converged).toBe(true)
  })
})

describe('ScannerService sample clips', () => {
  let scanner: ScannerService
  let root: string
  let onFileFound: jest.Mock

  const release = 'Nate Bargatze Hello World/Nate.Bargatze.Hello.World.2023.1080p.WEB.H264-NAISU'
  const samples = [
    `${release}/Sample/nate.bargatze.hello.world.2023.1080p.web.h264-naisu-sample.mkv`,
    'Movie (2020)/movie.2020.1080p-sample.mkv',
  ]
  const videos = [
    `${release}/nate.bargatze.hello.world.2023.1080p.web.h264-naisu.mkv`,
    'Free Samples (2012)/Free Samples (2012).mkv',
    'Movie (2020)/movie.2020.1080p.mkv',
  ]

  const absolute = (rel: string) => path.join(root, rel)

  beforeEach(() => {
    scanner = makeScanner()
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-spec-'))
    onFileFound = jest.fn()

    for (const rel of [...samples, ...videos]) {
      fs.mkdirSync(path.dirname(absolute(rel)), { recursive: true })
      fs.writeFileSync(absolute(rel), 'video')
    }
  })

  afterEach(() => {
    delete process.env.MOVIES_DIR
    delete process.env.TV_DIR
    fs.rmSync(root, { recursive: true, force: true })
    jest.restoreAllMocks()
  })

  test('are left out of a movie scan, by the walk and by verification', async () => {
    process.env.MOVIES_DIR = root
    mockGlobStream(scanner, streamOf(globItems([samples[0], videos[0]].map(absolute))))

    const results = await scanner.scanMovies(onFileFound, new AbortController())

    expect(onFileFound.mock.calls.map(([p]) => p).sort()).toEqual(videos.map(absolute).sort())
    expect(results.foundMovies.sort()).toEqual(videos.map(absolute).sort())
  })

  test('are left out of a TV scan', async () => {
    process.env.TV_DIR = root
    mockGlobStream(scanner, streamOf(globItems([...samples, ...videos].map(absolute))))

    const results = await scanner.scanTv(onFileFound, new AbortController())

    expect(results.foundTV.sort()).toEqual(videos.map(absolute).sort())
  })
})

describe('ScannerService system folders', () => {
  let scanner: ScannerService
  let root: string
  let onFileFound: jest.Mock

  const media = [
    'Artists/Coldplay/[2000] Parachutes/01 - Don\'t Panic.flac',
    'Artists/Metallica/...And Justice for All/01 - Blackened.flac',
    'Show/Season 01/Show S01E01.mkv',
  ]
  const system = [
    '#recycle/Artists/Post Malone/01. Wrong Ones.flac',
    '#recycle/Pluribus/Pluribus.S01E01.mkv',
    '#snapshot/GMT-05-2026.11.01/Show/Season 01/Show S01E01.mkv',
    'Artists/Coldplay/@eaDir/01 - Don\'t Panic.flac',
    '@Recycle/Show S01E02.mkv',
    '.@__thumb/Show S01E03.mkv',
    '.Trash-1000/files/Show S01E04.mkv',
    '$RECYCLE.BIN/S-1-5-21/Show S01E05.mkv',
    'System Volume Information/Show S01E06.mkv',
    'lost+found/#1234.flac',
    '.hidden/Show S01E07.mkv',
    'Artists/Coldplay/[2000] Parachutes/._01 - Don\'t Panic.flac',
  ]

  const absolute = (rel: string) => path.join(root, rel)

  beforeEach(() => {
    scanner = makeScanner()
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-spec-'))
    onFileFound = jest.fn()

    for (const rel of [...media, ...system]) {
      fs.mkdirSync(path.dirname(absolute(rel)), { recursive: true })
      fs.writeFileSync(absolute(rel), 'media')
    }
  })

  afterEach(() => {
    delete process.env.MUSIC_DIR
    delete process.env.TV_DIR
    fs.rmSync(root, { recursive: true, force: true })
    jest.restoreAllMocks()
  })

  const expectOnly = (expected: string[]) => {
    expect(onFileFound.mock.calls.map(([p]) => p).sort()).toEqual(expected.map(absolute).sort())
  }

  test('are not walked by the real glob, nor recovered by verification', async () => {
    process.env.TV_DIR = root

    const results = await scanner.scanTv(onFileFound, new AbortController())

    expectOnly(media.filter((rel) => rel.endsWith('.mkv')))
    expect(results.verification[MediaType.TV].recoveredFiles).toEqual([])
  })

  test('leave a name that opens with an ellipsis to the walk', async () => {
    process.env.MUSIC_DIR = root

    const results = await scanner.scanMusic(onFileFound, new AbortController())

    expectOnly(media.filter((rel) => rel.endsWith('.flac')))
    expect(results.verification[MediaType.MUSIC].recoveredFiles).toEqual([])
  })

  test('are left out when the walk returns them', async () => {
    process.env.MUSIC_DIR = root
    const flac = [...media, ...system].filter((rel) => rel.endsWith('.flac'))
    mockGlobStream(scanner, streamOf(globItems(flac.map(absolute))))

    await scanner.scanMusic(onFileFound, new AbortController())

    expectOnly(media.filter((rel) => rel.endsWith('.flac')))
  })

  test('only count below the library root', async () => {
    const nested = path.join(root, '.config', 'media', '#recycle-not')
    fs.mkdirSync(path.join(nested, 'Show', 'Season 01'), { recursive: true })
    fs.writeFileSync(path.join(nested, 'Show', 'Season 01', 'Show S01E01.mkv'), 'media')
    process.env.TV_DIR = nested

    await scanner.scanTv(onFileFound, new AbortController())

    expect(onFileFound.mock.calls.map(([p]) => p)).toEqual([path.join(nested, 'Show', 'Season 01', 'Show S01E01.mkv')])
  })
})

describe('ScannerService folders named like videos', () => {
  let scanner: ScannerService
  let tvDir: string
  let onFileFound: jest.Mock

  const folder = 'Cheers/Cheers.S08.1080p.WEB-DL.DD2.0.H.264-TrollHD.mkv'
  const videos = [
    `${folder}/Cheers.S08E01.1080p.WEB-DL.DD2.0.H.264-TrollHD.mkv`,
    'Cheers/Season 01/Cheers S01E01.mkv',
  ]

  const absolute = (rel: string) => path.join(tvDir, rel)

  beforeEach(() => {
    scanner = makeScanner()
    tvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-spec-'))
    process.env.TV_DIR = tvDir
    onFileFound = jest.fn()

    for (const rel of videos) {
      fs.mkdirSync(path.dirname(absolute(rel)), { recursive: true })
      fs.writeFileSync(absolute(rel), 'video')
    }
    fs.symlinkSync(absolute(videos[1]), absolute('Cheers/Season 01/Cheers S01E01 (link).mkv'))
    fs.symlinkSync(absolute(folder), absolute('Cheers/Season 08.mkv'))
    fs.symlinkSync(absolute('Cheers/missing.mkv'), absolute('Cheers/Season 01/Dangling.mkv'))
  })

  afterEach(() => {
    delete process.env.TV_DIR
    fs.rmSync(tvDir, { recursive: true, force: true })
    jest.restoreAllMocks()
  })

  const expected = () => [...videos, 'Cheers/Season 01/Cheers S01E01 (link).mkv'].map(absolute).sort()
  const notFiles = [folder, 'Cheers/Season 08.mkv', 'Cheers/Season 01/Dangling.mkv']

  test('are walked into, but never found as files', async () => {
    const results = await scanner.scanTv(onFileFound, new AbortController())

    const found = onFileFound.mock.calls.map(([p]) => p)
    expect(found).toEqual(expect.arrayContaining(expected()))
    for (const rel of notFiles) {
      expect(found).not.toContain(absolute(rel))
    }
    expect(results.verification[MediaType.TV].recoveredFiles).toEqual([])
  })

  test('nor recovered as files by verification', async () => {
    mockGlobStream(scanner, streamOf([]))

    const results = await scanner.scanTv(onFileFound, new AbortController())

    expect(onFileFound.mock.calls.map(([p]) => p).sort()).toEqual(expected())
    expect(results.verification[MediaType.TV].converged).toBe(true)
  })
})

describe('ScannerService DVD folders', () => {
  let scanner: ScannerService
  let moviesDir: string
  let onFileFound: jest.Mock

  const dvd = [
    'DVD Movie (2003)/VIDEO_TS/VIDEO_TS.VOB',
    'DVD Movie (2003)/VIDEO_TS/VTS_01_0.VOB',
    'DVD Movie (2003)/VIDEO_TS/VTS_01_1.VOB',
    'DVD Movie (2003)/VIDEO_TS/VTS_01_2.VOB',
    'Loose Rip (2004)/VTS_01_1.VOB',
  ]
  const videos = ['Home Video (2001)/Home Video (2001).VOB']

  const absolute = (rel: string) => path.join(moviesDir, rel)

  beforeEach(() => {
    scanner = makeScanner()
    moviesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-spec-'))
    process.env.MOVIES_DIR = moviesDir
    onFileFound = jest.fn()

    for (const rel of [...dvd, ...videos]) {
      fs.mkdirSync(path.dirname(absolute(rel)), { recursive: true })
      fs.writeFileSync(absolute(rel), 'video')
    }
  })

  afterEach(() => {
    delete process.env.MOVIES_DIR
    fs.rmSync(moviesDir, { recursive: true, force: true })
    jest.restoreAllMocks()
  })

  test('are left out, once per folder, and a VOB on its own is found', async () => {
    const results = await scanner.scanMovies(onFileFound, new AbortController())

    expect(onFileFound.mock.calls.map(([p]) => p)).toEqual(videos.map(absolute))
    expect(results.dvdFolders[MediaType.MOVIES].sort()).toEqual([
      absolute('DVD Movie (2003)/VIDEO_TS'),
      absolute('Loose Rip (2004)'),
    ])
  })

  test('are counted afresh after a reset', async () => {
    await scanner.scanMovies(onFileFound, new AbortController())
    scanner.reset()
    const results = await scanner.scanMovies(onFileFound, new AbortController())

    expect(results.dvdFolders[MediaType.MOVIES]).toHaveLength(2)
  })
})
