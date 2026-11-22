// @ts-nocheck - File contains intentional type errors

import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  hasCapability,
  hasCapabilities,
  CapabilityAssignments,
  MediaServerAspects,
  MediaServerCapabilities,
  MediaServerRoles,
} from '../src'

describe('hasCapability()', () => {
  const userWithValidStaticAssignments: CapabilityAssignments = [
    'AdminApp.Login',
    'MusicReleases.List',
    'MusicArtists.Read',
    'MusicArtists.List',
  ]
  const userWithWildcardAssignments: CapabilityAssignments = [
    'AdminApp.*',
    'AdminApp.Login',
    '*.Login',
    'MusicReleases.List',
    'MusicArtists.Read',
    'MusicArtists.List',
  ]
  const userWithDoubleWildcardAssignment: CapabilityAssignments = [
    '*.*',
    'MusicReleases.List',
    'MusicArtists.Read',
    'MusicArtists.List',
  ]

  test('Without wildcards', () => {
    expect(hasCapability('MusicArtists.Read', userWithValidStaticAssignments)).toEqual(true)
    expect(hasCapability('AdminApp.Login', userWithValidStaticAssignments)).toEqual(true)
    expect(hasCapability('AdminApp.invalid', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('invalid.Login', userWithValidStaticAssignments)).toEqual(false)
  })

  test('With wildcards', () => {
    expect(hasCapability('AdminApp.Login', userWithWildcardAssignments)).toEqual(true)
    expect(hasCapability('AdminApp.anything', userWithWildcardAssignments)).toEqual(true)
    expect(hasCapability('anything.Login', userWithWildcardAssignments)).toEqual(true)
    expect(hasCapability('MusicArtists.List', userWithWildcardAssignments)).toEqual(true)
    expect(hasCapability('CinemaApp.Login', userWithWildcardAssignments)).toEqual(true)

    expect(hasCapability('invalid.invalid', userWithWildcardAssignments)).toEqual(false)
    expect(hasCapability('MusicReleases.invalid', userWithWildcardAssignments)).toEqual(false)
    expect(hasCapability('*.invalid', userWithWildcardAssignments)).toEqual(false)
    expect(hasCapability('invalid.*', userWithWildcardAssignments)).toEqual(false)
  })

  test('With double wildcard', () => {
    expect(hasCapability('AdminApp.Login', userWithDoubleWildcardAssignment)).toEqual(true)
    expect(hasCapability('AdminApp.anything', userWithDoubleWildcardAssignment)).toEqual(true)
    expect(hasCapability('anything.Login', userWithDoubleWildcardAssignment)).toEqual(true)
    expect(hasCapability('MusicArtists.List', userWithDoubleWildcardAssignment)).toEqual(true)
    expect(hasCapability('CinemaApp.Login', userWithDoubleWildcardAssignment)).toEqual(true)
    expect(hasCapability('anything.anything', userWithDoubleWildcardAssignment)).toEqual(true)

    expect(hasCapability('.anything', userWithDoubleWildcardAssignment)).toEqual(false)
    expect(hasCapability('anything.', userWithDoubleWildcardAssignment)).toEqual(false)
    expect(hasCapability('.', userWithDoubleWildcardAssignment)).toEqual(false)
  })

  test('Malformatted', () => {
    expect(hasCapability('UnknownComponent.UnknownAction', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('UnknownComponent.*', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('*.UnknownAction', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('*', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('*.*.*', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('**', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('MusicArtistsLogin', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability('Login.MusicArtists', userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability(undefined, userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability(null, userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability(1, userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability(userWithValidStaticAssignments, userWithValidStaticAssignments)).toEqual(false)
    expect(hasCapability(userWithValidStaticAssignments, null)).toEqual(false)
    expect(hasCapability(userWithValidStaticAssignments, undefined)).toEqual(false)
    expect(hasCapability(userWithValidStaticAssignments, [null])).toEqual(false)
    // eslint-disable-next-line no-sparse-arrays
    expect(hasCapability(userWithValidStaticAssignments, [,,,])).toEqual(false)
    expect(hasCapability(userWithValidStaticAssignments, [[]])).toEqual(false)
    expect(hasCapability('.', [])).toEqual(false)
  })
})

describe('hasAllCapabilities()', () => {
  const userWithWildcardAssignments: CapabilityAssignments = [
    'AdminApp.*',
    'AdminApp.Login',
    '*.Login',
    'MusicReleases.List',
    'MusicArtists.Read',
    'MusicArtists.List',
  ]

  test('Multi', () => {
    expect(hasCapabilities(['MusicArtists.Read', 'AdminApp.Login'], userWithWildcardAssignments)).toEqual(true)
    expect(hasCapabilities(['AdminApp.Login', 'MusicArtists.List'], userWithWildcardAssignments)).toEqual(true)

    expect(hasCapabilities(['AdminApp.Login', 'MusicArtists.List', 'MusicReleases.invalid'], userWithWildcardAssignments)).toEqual(false)
    expect(hasCapabilities(['CinemaApp.List'], userWithWildcardAssignments)).toEqual(false)
  })
})

describe('Backups capabilities', () => {
  test('Satisfied by the wildcards the admin roles hold', () => {
    expect(hasCapability('Backups.Operate', ['*.*'])).toEqual(true)
    expect(hasCapability('Backups.Read', ['Backups.*'])).toEqual(true)
  })

  test('Registered in the master lists', () => {
    expect(MediaServerAspects).toContain('Backups')

    for (const capability of [
      'Backups.Create',
      'Backups.Read',
      'Backups.Update',
      'Backups.Delete',
      'Backups.Operate',
    ]) {
      expect(MediaServerCapabilities).toContain(capability)
    }
  })

  // Backups are a server-administration surface, so only the administrative roles reach them
  test.each([
    'media_apps_user',
    'music_user',
    'photos_user',
    'newcomer',
  ])('Not granted to the %s role', (role) => {
    expect(hasCapability('Backups.Read', MediaServerRoles[role].capabilities)).toEqual(false)
  })
})

describe('Invitation management is reserved for the server owner', () => {
  const OWNER_ONLY_CAPABILITIES = [
    'Invitations.Create',
    'Invitations.Update',
    'Invitations.Delete',
  ]

  const withheldFrom = (role) => MediaServerCapabilities.filter(
    (capability) => !hasCapability(capability, MediaServerRoles[role].capabilities),
  )

  test('The owner holds every capability in the master list', () => {
    expect(withheldFrom('owner')).toEqual([])
  })

  test('The administrator holds every capability in the master list except managing invitations', () => {
    expect(withheldFrom('administrator')).toEqual(OWNER_ONLY_CAPABILITIES)
    expect(hasCapability('Invitations.Read', MediaServerRoles.administrator.capabilities)).toEqual(true)
  })
})

describe('Cinema capabilities', () => {
  const CINEMA_CAPABILITIES = [
    'CinemaApp.Login',
    'Movies.Read',
    'Movies.Play',
    'TVShows.Read',
    'TVEpisodes.Read',
    'TVEpisodes.Play',
    'CinemaGenres.Read',
    'CinemaHistory.Create',
    'CinemaHistory.Read',
    'CinemaHistory.Delete',
  ]

  test('Registered in the master lists', () => {
    for (const aspect of ['Movies', 'TVShows', 'TVEpisodes', 'CinemaGenres', 'CinemaHistory']) {
      expect(MediaServerAspects).toContain(aspect)
    }

    for (const capability of CINEMA_CAPABILITIES) {
      expect(MediaServerCapabilities).toContain(capability)
    }
  })

  test.each(['media_apps_user', 'cinema_user'])('Granted in full to the %s role', (role) => {
    for (const capability of CINEMA_CAPABILITIES) {
      expect(hasCapability(capability, MediaServerRoles[role].capabilities)).toEqual(true)
    }
  })

  // Watching is the whole point of a role that only holds the login capability, so it must not reach it
  test('Withheld from the newcomer role apart from logging in', () => {
    expect(hasCapability('CinemaApp.Login', MediaServerRoles.newcomer.capabilities)).toEqual(true)

    for (const capability of CINEMA_CAPABILITIES.filter((cap) => cap !== 'CinemaApp.Login')) {
      expect(hasCapability(capability, MediaServerRoles.newcomer.capabilities)).toEqual(false)
    }
  })

  test.each(['music_user', 'photos_user'])('Withheld from the %s role', (role) => {
    for (const capability of CINEMA_CAPABILITIES) {
      expect(hasCapability(capability, MediaServerRoles[role].capabilities)).toEqual(false)
    }
  })

  // The guard ANDs its list, so playing needs an aspect of its own per stream endpoint
  test('Playing is a separate capability from reading', () => {
    expect(hasCapability('Movies.Play', ['Movies.Read'])).toEqual(false)
    expect(hasCapability('TVEpisodes.Play', ['TVEpisodes.Read'])).toEqual(false)
    expect(hasCapabilities(['Movies.Read', 'Movies.Play'], ['Movies.*'])).toEqual(true)
  })
})

// Artwork is shared by everyone on the server, so changing it is an administrative act
describe('Cinema artwork capabilities', () => {
  test('Registered in the master lists', () => {
    expect(MediaServerAspects).toContain('CinemaArtwork')
    expect(MediaServerCapabilities).toContain('CinemaArtwork.Update')
  })

  test.each(['owner', 'administrator'])('Granted to the %s role', (role) => {
    expect(hasCapability('CinemaArtwork.Update', MediaServerRoles[role].capabilities)).toEqual(true)
  })

  test.each(['media_apps_user', 'cinema_user', 'music_user', 'photos_user', 'newcomer'])('Withheld from the %s role', (role) => {
    expect(hasCapability('CinemaArtwork.Update', MediaServerRoles[role].capabilities)).toEqual(false)
  })
})

// Browsing the server's folders reveals its filesystem layout, so only the administrative roles may
describe('Files capabilities', () => {
  test('Registered in the master lists', () => {
    expect(MediaServerAspects).toContain('Files')
    expect(MediaServerCapabilities).toContain('Files.List')
  })

  test.each(['owner', 'administrator'])('Granted to the %s role', (role) => {
    expect(hasCapability('Files.List', MediaServerRoles[role].capabilities)).toEqual(true)
  })

  test.each(['media_apps_user', 'cinema_user', 'music_user', 'photos_user', 'newcomer'])('Withheld from the %s role', (role) => {
    expect(hasCapability('Files.List', MediaServerRoles[role].capabilities)).toEqual(false)
  })
})
