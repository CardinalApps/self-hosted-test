import { describe, test, expect, beforeEach, afterEach } from '@jest/globals'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

import { CinemaVideoRole } from '../../../cinema/enums'
import { MovieResolution } from './types'
import { decodeNfo, findMovieNfo, findMovieNfoFor, movieNfoCandidates, NFO_MAX_BYTES, parseMovieNfo } from './movie-nfo'

const crlf = (lines: string[]) => lines.join('\r\n')

// The real files from a library, byte for byte apart from the BOM, which the decoding tests add back
const INDEPENDENCE_DAY = crlf([
  'https://www.imdb.com/title/tt0116629/',
  '',
  'On July 2, a giant alien mothership enters orbit around Earth and deploys several dozen saucer-shaped \'destroyer\' spacecraft that quickly lay waste to major cities around the planet. On July 3, the United States conducts a coordinated counterattack that fails. On July 4, a plan is devised to gain access to the interior of the alien mothership in space, in order to plant a nuclear missile.',
  '',
  'Directors : Roland Emmerich',
  'Writers : Dean Devlin (screenplay), Roland Emmerich (screenplay)',
  'Stars : Jeff Goldblum, Will Smith, Bill Pullman, Mary McDonnell',
  '',
  'Source......... BluRay',
  'Bitrate........ 5760kbps',
  'Audio.......... AC3 5.1 English',
  'Subtitles...... English',
])

const HUGO = crlf([
  'Hugo 2011 1080p BluRay DTS x264-LiNG',
  '',
  'General Information',
  'RUNTiME.........: 02h:06m:21s',
  'SiZE............: 14.1 GB',
  'ViDEO CODEC.....: x264, 2pass, L4.1',
  'RESOLUTiON......: 1920x1080',
  'SOURCE..........: BluRay 1080p AVC DTS MA 5.1 24-bit',
  'IMDb............: www.imdb.com/title/tt0970179/',
  'IMDb RATiNG.....: 8.2/10',
  '',
  'Post Information',
  'ENCODER.........: Linghuteng',
  'RELEASE DATE....: 02/29/2012',
])

const NATE_BARGATZE = crlf([
  'Nate.Bargatze.Hello.World.2023.1080p.WEB.H264-NAISU ',
  '',
  '        Size: 4611M',
  '       Files: 10F',
  '        Date: 2023-01-31',
  '    Duration: 1 h 0 min',
  '',
  '      Source: Web',
  '    Encoding: H264',
  '',
  '',
  'https://www.imdb.com/title/tt24165132/',
  '',
])

const KODI = `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<!-- created on 2024-01-01 - tinyMediaManager -->
<movie>
  <title>Godzilla Minus One</title>
  <originaltitle>ゴジラ-1.0</originaltitle>
  <sorttitle>Godzilla Minus One</sorttitle>
  <year>2023</year>
  <ratings>
    <rating name="imdb" max="10" default="true"><value>7.7</value><votes>10000</votes></rating>
  </ratings>
  <outline>Short.</outline>
  <plot>Post-war Japan is at its lowest point when a new crisis emerges &amp; it takes the form of a giant monster.</plot>
  <tagline>Postwar Japan. From zero to minus.</tagline>
  <mpaa>US:PG-13</mpaa>
  <uniqueid type="imdb" default="true">tt23289160</uniqueid>
  <uniqueid type="tmdb">940721</uniqueid>
  <premiered>2023-11-03</premiered>
  <studio>Toho Studios</studio>
  <studio>Robot Communications</studio>
  <actor><name>Ryunosuke Kamiki</name><role>Koichi Shikishima</role></actor>
  <fileinfo><streamdetails><video><codec>h264</codec></video></streamdetails></fileinfo>
</movie>
`

describe('parseMovieNfo: Kodi XML', () => {
  test('reads the movie fields', () => {
    expect(parseMovieNfo(KODI)).toEqual({
      format: 'kodi',
      title: 'Godzilla Minus One',
      originalTitle: 'ゴジラ-1.0',
      year: 2023,
      releaseDate: '2023-11-03',
      overview: 'Post-war Japan is at its lowest point when a new crisis emerges & it takes the form of a giant monster.',
      tagline: 'Postwar Japan. From zero to minus.',
      contentRating: 'PG-13',
      studio: 'Toho Studios',
      ids: { imdb: 'tt23289160', tmdb: '940721' },
    })
  })

  test('falls back to the outline, the premiere year and the older id elements', () => {
    const nfo = parseMovieNfo(`<movie>
      <title>Hugo</title>
      <outline>A boy in a train station.</outline>
      <premiered>2011-11-23</premiered>
      <mpaa>Rated PG</mpaa>
      <id>tt0970179</id>
      <tmdbid>44826</tmdbid>
    </movie>`)

    expect(nfo).toMatchObject({
      title: 'Hugo',
      year: 2011,
      releaseDate: '2011-11-23',
      overview: 'A boy in a train station.',
      contentRating: 'PG',
      ids: { imdb: 'tt0970179', tmdb: '44826' },
    })
  })

  test('<imdbid> is read, and an <id> that is not an IMDb id is not guessed at', () => {
    expect(parseMovieNfo('<movie><title>X</title><imdbid>tt0116629</imdbid><id>602</id></movie>')?.ids).toEqual({ imdb: 'tt0116629' })
  })

  test('ignores ids that are not ids', () => {
    const nfo = parseMovieNfo(`<movie><title>X</title>
      <uniqueid type="imdb">0116629</uniqueid>
      <uniqueid type="tmdb">tt0116629</uniqueid>
    </movie>`)

    expect(nfo?.ids).toEqual({})
  })

  test('the template placeholder for a rating is not a rating', () => {
    expect(parseMovieNfo('<movie><title>X</title><mpaa>MPAA certification</mpaa></movie>')?.contentRating).toBeUndefined()
  })

  test('an implausible year is dropped', () => {
    expect(parseMovieNfo('<movie><title>X</title><year>0</year></movie>')?.year).toBeUndefined()
    expect(parseMovieNfo('<movie><title>X</title><year>1600</year></movie>')?.year).toBeUndefined()
  })

  test('CDATA, numeric references and an empty title', () => {
    const nfo = parseMovieNfo('<movie><title>  </title><plot><![CDATA[A <b>bold</b> plot]]></plot><tagline>Caf&#233; &#x2014; &lt;3</tagline></movie>')

    expect(nfo?.title).toBeUndefined()
    expect(nfo?.overview).toBe('A <b>bold</b> plot')
    expect(nfo?.tagline).toBe('Café — <3')
  })

  test('a URL after the XML still gives the ids', () => {
    expect(parseMovieNfo('<movie><title>Independence Day</title></movie>\nhttps://www.imdb.com/title/tt0116629/')?.ids)
      .toEqual({ imdb: 'tt0116629' })
  })

  test('other roots are not movie NFOs', () => {
    expect(parseMovieNfo('<tvshow><title>Show</title></tvshow>')).toBeNull()
    expect(parseMovieNfo('<episodedetails><title>Pilot</title></episodedetails>')).toBeNull()
  })

  test('malformed XML is ignored', () => {
    expect(parseMovieNfo('<movie><title>Unclosed</movie>')).toBeNull()
    expect(parseMovieNfo('<movie><title>Never closed')).toBeNull()
    expect(parseMovieNfo('<movie><title attr="unterminated>X</title></movie>')).toBeNull()
    expect(parseMovieNfo('<movie><!-- unterminated comment</movie>')).toBeNull()
    expect(parseMovieNfo('<>')).toBeNull()
    expect(parseMovieNfo('')).toBeNull()
  })

  test('entities are never declared or expanded', () => {
    const external = `<?xml version="1.0"?>
<!DOCTYPE movie [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
<movie><title>&xxe;</title></movie>`

    expect(parseMovieNfo(external)?.title).toBe('&xxe;')

    const laughs = `<!DOCTYPE movie [
  <!ENTITY lol "lol">
  <!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">
]><movie><title>&lol2;</title></movie>`

    expect(parseMovieNfo(laughs)?.title).toBe('&lol2;')
  })

  test('nesting deeper than any NFO needs is refused', () => {
    expect(parseMovieNfo(`<movie>${'<a>'.repeat(500)}${'</a>'.repeat(500)}</movie>`)).toBeNull()
  })
})

describe('parseMovieNfo: URL NFOs', () => {
  test('an IMDb URL with a plain plot below it', () => {
    expect(parseMovieNfo(INDEPENDENCE_DAY)).toEqual({
      format: 'url',
      overview: expect.stringMatching(/^On July 2, a giant alien mothership .* plant a nuclear missile\.$/),
      ids: { imdb: 'tt0116629' },
    })
  })

  test('the other providers and URL shapes', () => {
    expect(parseMovieNfo('www.imdb.com/title/tt0116629')?.ids).toEqual({ imdb: 'tt0116629' })
    expect(parseMovieNfo('https://m.imdb.com/title/tt0116629/?ref_=fn_al_tt_1')?.ids).toEqual({ imdb: 'tt0116629' })
    expect(parseMovieNfo('https://www.themoviedb.org/movie/602-independence-day')?.ids).toEqual({ tmdb: '602' })
    expect(parseMovieNfo('https://thetvdb.com/?tab=series&id=73244')?.ids).toEqual({ tvdb: '73244' })
  })

  test('an ellipsis in the plot is still prose', () => {
    expect(parseMovieNfo('https://www.imdb.com/title/tt0116629/\n\nWait... the aliens have landed, and they are angry.')?.overview)
      .toBe('Wait... the aliens have landed, and they are angry.')
  })

  test('a URL alone has no overview', () => {
    expect(parseMovieNfo('https://www.imdb.com/title/tt0116629/\n')).toEqual({ format: 'url', ids: { imdb: 'tt0116629' } })
  })

  test('release info after the URL is not an overview', () => {
    const nfo = parseMovieNfo(crlf([
      'https://www.imdb.com/title/tt0116629/',
      'Source......... BluRay',
      'Audio.......... AC3 5.1 English',
    ]))

    expect(nfo?.overview).toBeUndefined()

    const art = parseMovieNfo([
      'https://www.imdb.com/title/tt0116629/',
      '',
      '██████╗ ██████╗  ██████╗ ██╗   ██╗██████╗',
      '██╔════╝██╔══██╗██╔═══██╗██║   ██║██╔══██╗',
    ].join('\n'))

    expect(art?.overview).toBeUndefined()
  })

  test('a URL inside a line of text is not a URL NFO', () => {
    expect(parseMovieNfo('See https://www.imdb.com/title/tt0116629/ for more')).toBeNull()
    expect(parseMovieNfo('https://example.com/title/tt0116629/')).toBeNull()
  })
})

describe('parseMovieNfo: release info NFOs', () => {
  test('are ignored, even when they mention an IMDb page', () => {
    expect(parseMovieNfo(HUGO)).toBeNull()
    expect(parseMovieNfo(NATE_BARGATZE)).toBeNull()
  })

  test('ASCII art and binary junk are ignored', () => {
    expect(parseMovieNfo('░▒▓█ GROUP █▓▒░\n\nRelease: x')).toBeNull()
    expect(parseMovieNfo('\u0000\u0001\u0002ÿ')).toBeNull()
  })
})

describe('decodeNfo', () => {
  test('a UTF-8 BOM and CRLF line ends', () => {
    const bytes = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(INDEPENDENCE_DAY, 'utf8')])
    const text = decodeNfo(bytes)

    expect(text.startsWith('https://www.imdb.com/title/tt0116629/\n\nOn July 2')).toBe(true)
    expect(text).not.toContain('\r')
    expect(parseMovieNfo(text)?.ids).toEqual({ imdb: 'tt0116629' })
  })

  test('UTF-16 with either byte order mark', () => {
    const little = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('<movie><title>Amélie</title></movie>', 'utf16le')])
    const big = Buffer.from(little.subarray(2)).swap16()

    expect(parseMovieNfo(decodeNfo(little))?.title).toBe('Amélie')
    expect(parseMovieNfo(decodeNfo(Buffer.concat([Buffer.from([0xfe, 0xff]), big])))?.title).toBe('Amélie')
  })

  test('bytes that are not UTF-8 are read as Latin-1', () => {
    const latin1 = Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><movie><title>Amélie</title></movie>', 'latin1')

    expect(parseMovieNfo(decodeNfo(latin1))?.title).toBe('Amélie')
  })
})

describe('movieNfoCandidates', () => {
  const stem = 'Independence.Day.1996.1080p.BluRay.x264-nikt0'

  test('the file\'s own NFO, in any case', () => {
    expect(movieNfoCandidates([`${stem}.mkv`, `${stem}.NFO`, 'movie.nfo'], stem, false)).toEqual([`${stem}.NFO`])
  })

  test('in its movie folder, then movie.nfo and the NFOs of the other versions', () => {
    expect(movieNfoCandidates(
      ['Movie (2020) [1080p].mkv', 'Movie (2020) [4K].mkv', 'Movie (2020) [4K].nfo', 'movie.nfo', 'notes.nfo'],
      'Movie (2020) [1080p]',
      true,
    )).toEqual(['movie.nfo', 'Movie (2020) [4K].nfo'])
  })

  test('an extra has no NFO of its own, only its movie\'s', () => {
    expect(movieNfoCandidates([`${stem}.mkv`, `${stem}.nfo`], null, true)).toEqual([`${stem}.nfo`])
  })
})

describe('findMovieNfo', () => {
  let folder: string

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'movie-nfo-spec-'))
  })

  afterEach(() => {
    fs.rmSync(folder, { recursive: true, force: true })
  })

  test('reads the first candidate that is a movie NFO', async () => {
    fs.writeFileSync(path.join(folder, 'Hugo.2011.1080p.BluRay.DTS.x264-LiNG.nfo'), HUGO)
    fs.writeFileSync(path.join(folder, 'movie.nfo'), '<movie><title>Hugo</title><year>2011</year></movie>')

    const found = await findMovieNfo(folder, 'Hugo.2011.1080p.BluRay.DTS.x264-LiNG', true)

    expect(found).toMatchObject({ fileName: 'movie.nfo', nfo: { title: 'Hugo', year: 2011 } })
  })

  test('a release info NFO alone gives nothing', async () => {
    fs.writeFileSync(path.join(folder, 'Hugo.2011.1080p.BluRay.DTS.x264-LiNG.nfo'), HUGO)

    expect(await findMovieNfo(folder, 'Hugo.2011.1080p.BluRay.DTS.x264-LiNG', true)).toBeNull()
  })

  test('an NFO larger than the cap is not read', async () => {
    const padding = ' '.repeat(NFO_MAX_BYTES)
    fs.writeFileSync(path.join(folder, 'Big.nfo'), `<movie><title>Big</title>${padding}</movie>`)

    expect(await findMovieNfo(folder, 'Big', false)).toBeNull()
  })

  test('a folder that cannot be read gives nothing', async () => {
    expect(await findMovieNfo(path.join(folder, 'missing'), 'Anything', true)).toBeNull()
  })

  test('a folder named like an NFO is not read', async () => {
    fs.mkdirSync(path.join(folder, 'movie.nfo'))

    expect(await findMovieNfo(folder, 'Anything', true)).toBeNull()
  })
})

describe('findMovieNfoFor', () => {
  let root: string

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'movie-nfo-spec-'))
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  const write = (relative: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true })
    fs.writeFileSync(path.join(root, relative), content)
    return path.join(root, relative)
  }

  test('a feature reads its own NFO, and movie.nfo only in its own movie folder', async () => {
    const video = write('Independence Day/Independence.Day.1996.1080p.BluRay.x264-nikt0.mkv', 'video')
    write('Independence Day/Independence.Day.1996.1080p.BluRay.x264-nikt0.nfo', INDEPENDENCE_DAY)
    const loose = write('Loose (2001).mkv', 'video')
    write('movie.nfo', '<movie><title>Wrong</title></movie>')

    const feature = { role: CinemaVideoRole.FEATURE, movieFolder: path.join(root, 'Independence Day') } as MovieResolution
    expect((await findMovieNfoFor(video, feature))?.nfo.ids).toEqual({ imdb: 'tt0116629' })
    expect(await findMovieNfoFor(loose, { role: CinemaVideoRole.FEATURE, movieFolder: null } as MovieResolution)).toBeNull()
  })

  test('an extra reads its movie\'s NFO, and an unsorted file reads none', async () => {
    write('Hugo (2011)/Hugo (2011).mkv', 'video')
    write('Hugo (2011)/Hugo (2011).nfo', '<movie><title>Hugo</title><year>2011</year></movie>')
    const trailer = write('Hugo (2011)/Extras/Trailer.mkv', 'video')
    write('Hugo (2011)/Extras/Trailer.nfo', '<movie><title>Trailer</title></movie>')

    const extra = { role: CinemaVideoRole.EXTRA, movieFolder: path.join(root, 'Hugo (2011)') } as MovieResolution
    expect((await findMovieNfoFor(trailer, extra))?.nfo.title).toBe('Hugo')
    expect(await findMovieNfoFor(trailer, { role: CinemaVideoRole.UNSORTED, movieFolder: null } as MovieResolution)).toBeNull()
  })
})
