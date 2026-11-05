import { MusicIndexingService } from './indexing.music.service'
import { MusicTrackMetadata } from '../../../music-track/music-track-metadata.entity'
import {
  splitDiscMarker,
  findDiscNumberInFolderStructure,
  findArtistNameInFolderStructure,
  findReleaseNameInFolderStructure,
  findReleaseYearInFolderStructure,
  findTrackNameInFolderStructure,
  findTrackNumberInFolderStructure,
} from './indexing.music-folder-structure'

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

    test('the disc number comes from the tag first, then the album tag marker, then the folders', () => {
      expect(service.determineDiscNumber(embedded({ album: 'Brotherhood (CD1)', disk: '{"no":2,"of":2}' }), [])).toEqual(2)
      expect(service.determineDiscNumber(embedded({ album: 'Brotherhood (CD2)', disk: '{"no":null,"of":null}' }), [])).toEqual(2)
      expect(service.determineDiscNumber(embedded({ album: 'Brotherhood' }), folder({ discNumber: '3' }))).toEqual(3)
      expect(service.determineDiscNumber(embedded({ album: 'Brotherhood' }), [])).toEqual(1)
    })
  })
})
