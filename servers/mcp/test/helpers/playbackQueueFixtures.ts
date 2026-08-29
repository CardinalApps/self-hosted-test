/** A queue as the Media Server serializes it, back-references and all. */
export const QUEUE = {
  queueId: 'queue-1',
  type: 'dynamic',
  dynamicType: 'house_mix',
  seedMediaType: 'music_release',
  seedMediaId: 'release-1',
  libraries: [{ id: 3, libraryId: 'library-1', name: 'Music', paths: ['/srv/music'] }],
  items: [
    { queueItemId: 'item-1', mediaType: 'music_track', mediaId: 'track-1', position: 0 },
    { queueItemId: 'item-2', mediaType: 'music_track', mediaId: 'track-2', position: 1 },
  ],
  user: { userId: 'user-1', username: 'brian', password: 'hashed-secret' },
  id: 7,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
}

export const QUEUE_ITEM = {
  queueItemId: 'item-3',
  mediaType: 'music_track',
  mediaId: 'track-3',
  position: 2,
  queue: QUEUE,
  id: 12,
  createdAt: '2026-01-01T00:00:00.000Z',
}
