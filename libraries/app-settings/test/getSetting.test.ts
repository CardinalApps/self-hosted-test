import {
  test,
  expect,
} from '@jest/globals'

import { getSetting, getDefaultSettings, settingSlug } from '../src'

test('get a setting', () => {
  const langFactory = getSetting('lang')
  const langField = langFactory?.('admin', 'en')

  expect(langField?.slug).toEqual('lang')
})

test('get default settings', () => {
  const defaults = getDefaultSettings('admin', 'en')

  expect(defaults?.lang).toEqual('en')
  expect(defaults?.theme).toEqual('light')
})

test('get a setting slug', () => {
  expect(settingSlug('theme')).toEqual('theme')
})

test('get a music setting', () => {
  expect(settingSlug('max_concurrent_audio_streams')).toEqual('max_concurrent_audio_streams')
})

test.each([
  'enable_cloud_backups',
  'enable_cloud_backups_music',
  'enable_cloud_backups_photos',
])('get the %s setting', (slug) => {
  const field = getSetting(slug)?.('admin', 'en')

  expect(field?.slug).toEqual(slug)
  expect(field?.type).toEqual('toggle')
  expect(field?.storage).toEqual('media_server')
  expect(field?.defaultValue).toEqual(false)
  expect(field?.label).toBeTruthy()
  expect(field?.description).toBeTruthy()
})
