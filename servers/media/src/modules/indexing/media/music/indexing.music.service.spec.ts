import { MusicIndexingService } from './indexing.music.service'
import { MusicTrackMetadata } from '../../../music-track/music-track-metadata.entity'
import {
  splitDiscMarker,
  findReleaseFolder,
  findDiscNumberInFolderStructure,
  findArtistNameInFolderStructure,
  findReleaseNameInFolderStructure,
  findReleaseYearInFolderStructure,
  findTrackNameInFolderStructure,
  findTrackNumberInFolderStructure,
} from './indexing.music-folder-structure'
import {
  ReleaseTrackIdentity,
  VARIOUS_ARTISTS,
  commonReleaseTitle,
  matchRelease,
  releaseArtistByMajority,
} from './indexing.music-release-identity'

describe('Music indexing', () => {
  describe('Find metadata in folder structure', () => {
    test('Disc number', () => {
      expect(findDiscNumberInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/CD 2/09 Psychopomp.mp3'))
        .toEqual(2)
      expect(findDiscNumberInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/CD2/09 Psychopomp.mp3'))
        .toEqual(2)
      expect(findDiscNumberInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/CD-2/09 Psychopomp.mp3'))
        .toEqual(2)
      expect(findDiscNumberInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/Disc 2/09 Psychopomp.mp3'))
        .toEqual(2)
      expect(findDiscNumberInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/Disc2/09 Psychopomp.mp3'))
        .toEqual(2)
      expect(findDiscNumberInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/Disc-2/09 Psychopomp.mp3'))
        .toEqual(2)
      expect(findDiscNumberInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual(null)
      expect(findDiscNumberInFolderStructure('/music/Wu-Tang Clan/Wu-Tang Clan - 1997 - Wu-Tang Forever (Disc 2)/01 Reunited.flac'))
        .toEqual(2)
      expect(findDiscNumberInFolderStructure('/music/Moby/Everything Is Wrong/CD2 (Bonus Disc)/01 - Underwater 1.flac'))
        .toEqual(2)
      expect(findDiscNumberInFolderStructure('/music/Mogwai/Discography/01 Track.flac'))
        .toEqual(null)
    })
    test('A release folder with a disc marker appended', () => {
      const discOne = '/music/Thank You Scientist/[2016] Stranger Heads Prevail (Disc 1)/09 Psychopomp.mp3'
      const discTwo = '/music/Thank You Scientist/[2016] Stranger Heads Prevail (CD2)/01 Mr. Invisible.mp3'

      for (const file of [discOne, discTwo]) {
        expect(findReleaseNameInFolderStructure(file)).toEqual('Stranger Heads Prevail')
        expect(findReleaseYearInFolderStructure(file)).toEqual(2016)
        expect(findArtistNameInFolderStructure(file)).toEqual('Thank You Scientist')
      }
      expect(findDiscNumberInFolderStructure(discTwo)).toEqual(2)
    })
    test('A disc folder that repeats the release folder name', () => {
      const file = '/music/Wu-Tang Clan/Wu-Tang Clan - 1997 - Wu-Tang Forever [FLAC]/Wu-Tang Clan - 1997 - Wu-Tang Forever (Disc 2)/01 Reunited.flac'

      expect(findReleaseNameInFolderStructure(file)).toEqual('Wu-Tang Clan - 1997 - Wu-Tang Forever [FLAC]')
      expect(findArtistNameInFolderStructure(file)).toEqual('Wu-Tang Clan')
      expect(findDiscNumberInFolderStructure(file)).toEqual(2)
    })
    test('Artist name', () => {
      expect(findArtistNameInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/CD 2/09 Psychopomp.mp3'))
        .toEqual('Thank You Scientist')
      expect(findArtistNameInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual('Thank You Scientist')
    })
    test('Release name', () => {
      expect(findReleaseNameInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/CD 2/09 Psychopomp.mp3'))
        .toEqual('Stranger Heads Prevail')
      expect(findReleaseNameInFolderStructure('/home/user1/music/Thank You Scientist/2016Stranger Heads Prevail/CD 2/09 Psychopomp.mp3'))
        .toEqual('2016Stranger Heads Prevail')
      expect(findReleaseNameInFolderStructure('/home/user1/music/Thank You Scientist/2016 - Stranger Heads Prevail/CD 2/09 Psychopomp.mp3'))
        .toEqual('Stranger Heads Prevail')
      expect(findReleaseNameInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual('Stranger Heads Prevail')
      expect(findReleaseNameInFolderStructure('/home/user1/music/Thank You Scientist/2016-Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual('Stranger Heads Prevail')
    })
    test('Release year', () => {
      expect(findReleaseYearInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/CD 2/09 Psychopomp.mp3'))
        .toEqual(2016)
      expect(findReleaseYearInFolderStructure('/home/user1/music/Thank You Scientist/(2016) Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual(2016)
      expect(findReleaseYearInFolderStructure('/home/user1/music/Thank You Scientist/2016 Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual(2016)
      expect(findReleaseYearInFolderStructure('/home/user1/music/Thank You Scientist/2016-Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual(2016)
      expect(findReleaseYearInFolderStructure('/home/user1/music/Thank You Scientist/2016 - Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual(2016)
      expect(findReleaseYearInFolderStructure('/home/user1/music/Thank You Scientist/2016Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual(null)
      expect(findReleaseYearInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual(null)
    })
    test('Track name', () => {
      expect(findTrackNameInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/CD 2/Psychopomp.mp3'))
        .toEqual('Psychopomp')
      expect(findTrackNameInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual('Psychopomp')
      expect(findTrackNameInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/09 - Psychopomp.mp3'))
        .toEqual('Psychopomp')
    })
    test('Track number', () => {
      expect(findTrackNumberInFolderStructure('/home/user1/music/Thank You Scientist/[2016] Stranger Heads Prevail/CD 2/9 Psychopomp.mp3'))
        .toEqual(9)
      expect(findTrackNumberInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/09 Psychopomp.mp3'))
        .toEqual(9)
      expect(findTrackNumberInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/09-Psychopomp.mp3'))
        .toEqual(9)
      expect(findTrackNumberInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/09 - Psychopomp.mp3'))
        .toEqual(9)
      expect(findTrackNumberInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/(0009) Psychopomp.mp3'))
        .toEqual(9)
      expect(findTrackNumberInFolderStructure('/home/user1/music/Thank You Scientist/Stranger Heads Prevail/Psychopomp.mp3'))
        .toEqual(null)
      expect(findTrackNumberInFolderStructure('/home/user1/music/Dream Theater/[2002] Six Degrees of Inner Turbulence/1-04 - The Great Debate.flac'))
        .toEqual(4)
      expect(findTrackNumberInFolderStructure('/home/user1/music/Dream Theater/[2002] Six Degrees of Inner Turbulence/(2-7) - The Great Debate.flac'))
        .toEqual(7)
      expect(findTrackNumberInFolderStructure('/home/user1/music/Dream Theater/[2002] Six Degrees of Inner Turbulence/02-10 - The Great Debate.flac'))
        .toEqual(10)
    })
  })

  describe('splitDiscMarker()', () => {
    test.each([
      ['Wu-Tang Forever (CD1)', 'Wu-Tang Forever', 1],
      ['Wu-Tang Forever (Disc 2)', 'Wu-Tang Forever', 2],
      ['All Eyez On Me [CD 2]', 'All Eyez On Me', 2],
      ['Temporal - Disc 1', 'Temporal', 1],
      ['Hardcore Will Never Die, But You Will CD2', 'Hardcore Will Never Die, But You Will', 2],
      ['Senjutsu (Disc 1 of 2)', 'Senjutsu', 1],
      ['Senjutsu, Disk 2', 'Senjutsu', 2],
      ['Stranger Heads Prevail (disc-2)', 'Stranger Heads Prevail', 2],
      ["Hurry Up, We're Dreaming (Disc One)", "Hurry Up, We're Dreaming", 1],
      ["Hurry Up, We're Dreaming (Disc Two)", "Hurry Up, We're Dreaming", 2],
      ['The Original Motion Picture Soundtrack (Disc Two)', 'The Original Motion Picture Soundtrack', 2],
      ['Box Set - CD Ten', 'Box Set', 10],
      ['Senjutsu (Disc One of Two)', 'Senjutsu', 1],
    ])('%s', (title, name, disc) => {
      expect(splitDiscMarker(title)).toEqual({ name, disc })
    })

    test.each([
      'CD 1',
      'Disc 2',
      'Abcd 2',
      'Discovery',
      'Everything Is Wrong (Bonus Disc)',
      'Singles 93-03 (2CD)',
      'Live at Wembley CD 1 (Remastered)',
      'Disc One',
      'Twenty One',
    ])('leaves %s alone', (title) => {
      expect(splitDiscMarker(title)).toEqual({ name: title, disc: null })
    })
  })

  describe('release identity across discs', () => {
    const service = Object.create(MusicIndexingService.prototype) as MusicIndexingService
    const embedded = (tags: Record<string, string>) => Object.entries(tags).map(([metaKey, metaValue]) => ({
      metaKey,
      metaValue,
      metadataType: metaKey === 'disk' ? 'object' : 'string',
    })) as Partial<MusicTrackMetadata>[]
    const folder = (rows: Record<string, string>) => Object.entries(rows).map(([metaKey, metaValue]) => ({ metaKey, metaValue }))

    test('the album tag loses its disc marker', () => {
      expect(service.determineReleaseTitle(embedded({ album: 'Brotherhood (CD1)' }), [])).toEqual('Brotherhood')
      expect(service.determineReleaseTitle(embedded({ album: 'Brotherhood (CD2)' }), [])).toEqual('Brotherhood')
      expect(service.determineReleaseTitle(embedded({ albumsort: 'Temporal - Disc 2' }), [])).toEqual('Temporal')
      expect(service.determineReleaseTitle([], folder({ releaseName: 'Temporal (Disc 2)' }))).toEqual('Temporal')
    })

    test('a numeric album or album artist tag, as stored metadata reads back, is a string identity', () => {
      const stored = [
        { metaKey: 'album', metaValue: 18, metadataType: 'string' },
        { metaKey: 'albumartist', metaValue: 1755, metadataType: 'string' },
      ] as unknown as Partial<MusicTrackMetadata>[]

      expect(service.determineReleaseTitle(stored, [])).toEqual('18')
      expect(service.buildReleaseTrackIdentity(stored, [])).toMatchObject({ album: '18', albumArtist: '1755' })
    })

    test('the disc number comes from the tag first, then the album tag marker, then the folders', () => {
      expect(service.determineDiscNumber(embedded({ album: 'Brotherhood (CD1)', disk: '{"no":2,"of":2}' }), [])).toEqual(2)
      expect(service.determineDiscNumber(embedded({ album: 'Brotherhood (CD2)', disk: '{"no":null,"of":null}' }), [])).toEqual(2)
      expect(service.determineDiscNumber(embedded({ album: 'Brotherhood' }), folder({ discNumber: '3' }))).toEqual(3)
      expect(service.determineDiscNumber(embedded({ album: 'Brotherhood' }), [])).toEqual(1)
    })
  })

  describe('findReleaseFolder()', () => {
    test.each([
      ['/Artists/Katatonia/The Great Cold Distance/Disc 1 - The Great Cold Distance/01 Leaders.flac', '/Artists/Katatonia/The Great Cold Distance'],
      ['/Artists/M83/Hurry Up/CD2/01 Echoes.flac', '/Artists/M83/Hurry Up'],
      ['/Artists/Thank You Scientist/[2016] Stranger Heads Prevail (CD2)/01 Mr. Invisible.mp3', '/Artists/Thank You Scientist/[2016] Stranger Heads Prevail'],
      ['/Soundtracks/2015 - Spectre/01 Writing.flac', '/Soundtracks/2015 - Spectre'],
      ['/01 Loose Track.mp3', ''],
    ])('%s', (relativePath, folder) => {
      expect(findReleaseFolder(relativePath)).toEqual(folder)
    })
  })

  describe('matchRelease()', () => {
    const track = (album: string, rest: Partial<ReleaseTrackIdentity> = {}): ReleaseTrackIdentity => ({
      album, disc: 1, discTotal: null, year: 2015, albumArtist: null, ...rest,
    })

    test('tracks in one folder with one album tag are one release, whatever the track artists', () => {
      expect(matchRelease(track('Spectre'), [track('Spectre')], true)).toEqual('same-album')
      expect(matchRelease(track('Star Wars - Episode VI-  Return of the Jedi'), [track('Star Wars - Episode VI:  Return of the Jedi')], true))
        .toEqual('same-album')
    })

    test('the same album tag in another folder is not matched here', () => {
      expect(matchRelease(track('Spectre'), [track('Spectre')], false)).toEqual(null)
    })

    test('album artist tags that disagree keep releases apart', () => {
      expect(matchRelease(track('Split', { albumArtist: 'Band A' }), [track('Split', { albumArtist: 'Band B' })], true)).toEqual(null)
      expect(matchRelease(track('Split', { albumArtist: 'Band A' }), [track('Split', { albumArtist: 'band a' })], true)).toEqual('same-album')
    })

    describe('disc subtitles', () => {
      const discs = [
        track('The Great Cold Distance', { disc: 1, discTotal: 3, year: 2017, albumArtist: 'Katatonia' }),
        track('The Great Cold Distance - B-Sides & Extras', { disc: 2, discTotal: 3, year: 2017, albumArtist: 'Katatonia' }),
      ]
      const third = track('The Great Cold Distance - Live in Bulgaria with the Plovdiv Philharmonic Orchestra', {
        disc: 3, discTotal: 3, year: 2017, albumArtist: 'Katatonia',
      })

      test('a disc whose album tag adds a subtitle joins the release', () => {
        expect(matchRelease(third, discs, true)).toEqual('disc-subtitle')
        expect(matchRelease(discs[1], [discs[0]], true)).toEqual('disc-subtitle')
        expect(matchRelease(discs[0], [discs[1]], true)).toEqual('disc-subtitle')
      })

      test('sibling disc folders join too', () => {
        const dawn = track('Mellon Collie and the Infinite Sadness: Dawn to Dusk', { disc: 1, discTotal: 2, year: 1995 })
        const twilight = track('Mellon Collie and the Infinite Sadness: Twilight to Starlight', { disc: 2, discTotal: 2, year: 1995 })

        expect(matchRelease(twilight, [dawn], false)).toEqual('disc-subtitle')
      })

      test('the disc tags must agree on a total of more than one disc', () => {
        expect(matchRelease({ ...third, discTotal: 4 }, discs, true)).toEqual(null)
        expect(matchRelease({ ...third, discTotal: null }, discs, true)).toEqual(null)
        expect(matchRelease(track('Everything Is Wrong - Remixes', { discTotal: 1 }), [track('Everything Is Wrong')], true)).toEqual(null)
      })

      test('a disc that already carries another album tag does not take a second one', () => {
        expect(matchRelease({ ...third, disc: 2 }, discs, true)).toEqual(null)
      })

      test('the year must agree', () => {
        expect(matchRelease({ ...third, year: 2006 }, discs, true)).toEqual(null)
      })

      test('albums that only share the start of their name stay apart', () => {
        expect(matchRelease(track('Underwaters 1-5', { disc: 2, discTotal: 2 }), [track('Everything Is Wrong', { discTotal: 2 })], true))
          .toEqual(null)
        expect(matchRelease(track('Greatest Hits Vol. 2', { disc: 2, discTotal: 2 }), [track('Greatest Hits', { discTotal: 2 })], false))
          .toEqual(null)
      })
    })
  })

  test('commonReleaseTitle() keeps the shared name', () => {
    expect(commonReleaseTitle('The Great Cold Distance - B-Sides & Extras', 'The Great Cold Distance')).toEqual('The Great Cold Distance')
    expect(commonReleaseTitle('The Great Cold Distance', 'The Great Cold Distance - B-Sides & Extras')).toEqual('The Great Cold Distance')
    expect(commonReleaseTitle('Star Wars: A New Hope', 'Star Wars: A New Hope')).toEqual('Star Wars: A New Hope')
  })

  test('releaseArtistByMajority() picks the artist of most tracks, else Various Artists', () => {
    expect(releaseArtistByMajority(new Map([['Thomas Newman', 24], ['Thomas Newman feat. Tambuco', 2]]))).toEqual('Thomas Newman')
    expect(releaseArtistByMajority(new Map([['Shirley Bassey', 4], ['Tom Jones', 18], ['Radio Spot', 3]])))
      .toEqual('Tom Jones')
    expect(releaseArtistByMajority(new Map([['The John Barry Orchestra', 9], ['Shirley Bassey', 4], ['Tom Jones', 3], ['Radio Spot', 3]])))
      .toEqual(VARIOUS_ARTISTS)
    expect(releaseArtistByMajority(new Map([['Band A', 1], ['Band B', 1]]))).toEqual(VARIOUS_ARTISTS)
  })
})
