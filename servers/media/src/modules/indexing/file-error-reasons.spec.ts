import { describe, test, expect } from '@jest/globals'

import { FileErrorReason, fileErrorDetails, fileErrorReason } from './file-error-reasons'

describe('fileErrorReason', () => {
  test('a container no reader understands is damaged, or not what its extension says', () => {
    expect(fileErrorReason('Could not probe the video container: ffprobe exited with code 1: /tv/Cops S17E14.avi: Invalid data found when processing input'))
      .toBe(FileErrorReason.UNREADABLE)
    expect(fileErrorReason('Could not probe the video container: Unrecognized video container: cops.s33e06.mkv'))
      .toBe(FileErrorReason.UNREADABLE)
  })

  test('an MP4 without its index is incomplete', () => {
    expect(fileErrorReason('Could not probe the video container: No moov box')).toBe(FileErrorReason.INCOMPLETE)
    expect(fileErrorReason('ffprobe exited with code 1: [mov,mp4,m4a,3gp,3g2,mj2 @ 0x6] moov atom not found')).toBe(FileErrorReason.INCOMPLETE)
  })

  test('a folder with a file name', () => {
    expect(fileErrorReason('Could not probe the video container: EISDIR: illegal operation on a directory, read')).toBe(FileErrorReason.FOLDER)
  })

  test('anything else keeps only its message', () => {
    expect(fileErrorReason('SQLITE_BUSY: database is locked')).toBeNull()
    expect(fileErrorReason(undefined)).toBeNull()
  })
})

describe('fileErrorDetails', () => {
  test('keeps the raw message beside the reason', () => {
    expect(fileErrorDetails('Could not probe the video container: No moov box')).toEqual({
      message: 'Could not probe the video container: No moov box',
      reason: FileErrorReason.INCOMPLETE,
    })
    expect(fileErrorDetails('SQLITE_BUSY: database is locked')).toEqual({ message: 'SQLITE_BUSY: database is locked' })
  })
})
