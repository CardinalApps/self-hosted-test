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

test('the backup upload limit ships on', () => {
  const field = getSetting('enable_backup_upload_limit')?.('admin', 'en')

  expect(field?.slug).toEqual('enable_backup_upload_limit')
  expect(field?.type).toEqual('toggle')
  expect(field?.storage).toEqual('media_server')
  expect(field?.defaultValue).toEqual(true)
  expect(field?.label).toBeTruthy()
  expect(field?.description).toBeTruthy()
})

test('the backup upload limit ships at 5 MB/s', () => {
  const field = getSetting('backup_upload_limit_mb_per_second')?.('admin', 'en')

  expect(field?.slug).toEqual('backup_upload_limit_mb_per_second')
  expect(field?.type).toEqual('number')
  expect(field?.storage).toEqual('media_server')
  expect(field?.defaultValue).toEqual(5)
  expect(field?.label).toBeTruthy()
  expect(field?.description).toBeTruthy()
})

test('both halves of the upload limit are server defaults for the admin app', () => {
  const defaults = getDefaultSettings('admin', 'en', 'media_server')

  expect(defaults?.enable_backup_upload_limit).toEqual(true)
  expect(defaults?.backup_upload_limit_mb_per_second).toEqual(5)
})
