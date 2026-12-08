# Music media kit

Import from `@cardinalapps/ui/media/music` (or `@cardinalapps/ui/media/music/<Folder>`). Every piece is connected
to the store where legacy's was (playback, rating, covers, kiosk), so pages pass data, not handlers.

**Red is `primary`.** `text-primary` / `bg-primary` are the brand red. `text-accent` / `bg-accent` are the hover
surface (a shadcn alias), not red. The kit uses red only for what is playing.

## TrackRow, TrackRowSkeleton, TrackGhost, TrackRating

```tsx
<TrackRow trackId={t.musicTrackId} title={t.title} artistName={t.artists?.[0]?.name} artistTo={artistUrl}
  releaseTitle={t.release?.title} releaseTo={releaseUrl} coverId={t.release?.id} duration={t.duration}
  plays={t.playCount} rating={t.rating} queueIds={restOfDisc} />
```

| Prop | |
|---|---|
| `trackId` | `musicTrackId` (required) |
| `title` | required |
| `number` | track number; leads the row instead of the cover (Release page) |
| `artistName`, `artistTo` / `releaseTitle`, `releaseTo` | text and optional route. A column appears only when its name prop is given (even `''`), so keep the same props on every row of a list |
| `duration` | seconds |
| `plays` | shown on hover or focus (desktop); nothing for 0 |
| `rating`, `canRate` (default true) | the rating control reads `max_rating` / `enable_half_ratings` itself |
| `coverId` | the release's numeric `id` for `useReleaseCover`; omit for a note glyph. `art` overrides with a URL |
| `queueIds` | what Play queues (this track first, the rest after). Default: this track |
| `onPlay` | replaces Play (queue jump). Pause still pauses |
| `selected`, `unavailable` | selection (hover surface + ink bar); dimmed and inert |

States are derived: playing (red title, moving bars), paused-current (still bars), loading (spinner),
`aria-current` on the current track, double-click plays when nothing plays (legacy rule). 48px tall.
An unrated star waits for the row's hover or focus; a tap focuses the row, and on a phone the star
takes no room until then.
`TrackRowSkeleton` (`numbered?`) is the same height: use it as VirtualList's `placeholder`.
`TrackGhost` (`label?`) is the empty-list stand-in. `TrackRating` (`trackId`, `title`, `rating`) works alone.

## ReleaseCard, ReleaseCardSkeleton, ReleaseGhost

```tsx
<ReleaseCard releaseId={r.musicReleaseId} coverId={r.id} title={r.title} to={releaseUrl}
  artistName={r.artist?.name} artistTo={artistUrl} year={r.year} tracks={r.tracks} />
```

Props: `releaseId`, `title` (required); `coverId`, `hasArtwork` (default true), `to`, `artistName`, `artistTo`,
`year`, `tracks` (`{musicTrackId, trackNumber}[]`; no tracks = no Play), `coverSize` (`'medium'` | `'small'`),
`art`. Square, fills its parent's width. Play plays the release in track-number order; while it plays the
button stays with red bars. `ReleaseCardSkeleton` (`captions?`: `true`, `'title'` or `false`, to match
the cards that replace it), `ReleaseGhost` (`title?`).
No square grid ships here: `VirtualGrid`/`PosterGrid` need a `square` shape (see report).

## ArtistTile, ArtistTileSkeleton

```tsx
<ArtistTile artistId={a.musicArtistId} name={a.name} to={artistUrl} numReleases={n} numTracks={m} />
```

Props: `name` (required), `artistId`, `to`, `numReleases`, `numTracks`, `image` (kiosk mode swaps in a demo image).
Full-width, 56px; one link. Works as a list row and a grid cell.

## VirtualList

```tsx
<VirtualList virtualViewName="tracks-page" data={data} paging={query}
  placeholder={<TrackRowSkeleton />} renderItem={(t) => <TrackRow ... />} aria-labelledby={titleId} />
```

Props: `virtualViewName`, `data` (RTK infinite data), `paging` (`isSuccess`, `hasNextPage`, `hasPreviousPage`,
`fetchNextPage`, `fetchPreviousPage`, `isFetchingNextPage`, `isFetchingPreviousPage` — the query result fits),
`renderItem(item, index)`, `placeholder` (also sets the row height), `overscan` (8), `aria-label(ledby)`,
`data-testid`. Window scroll, one item per row, `useVirtualRows` + `useVirtualPaging` as VirtualGrid. Start the
query at `pageParamForView(savedView)` as legacy does. Up/Down/PageUp/PageDown move focus row to row.

## DiskMap

```tsx
<DiskMap blocks={blocks} palette={colors} groupLinks={links} groupImages={covers} loading={!summary} />
```

Props as legacy: `blocks` (`DiskMapBlock[]`), `palette`, `loading`, `animate` (true), `activeGroupId`,
`groupLinks` (app routes), `groupImages`, `onBlockClick`, `label`, `className` (sizes the frame; default 2:3,
full width). Kiosk mode shows a disabled placeholder. Out of the tab order, `role="img"` summary.

## Beads, BeadsSkeleton

```tsx
<Beads beads={tracks.map((t) => ({ id: t.musicTrackId, value: t.playCount, label: t.title }))} />
```

`beads` (`{id?, value?, label?}[]`), `label`. Dots sized by plays (6 steps), unplayed = outline.
`BeadsSkeleton` (`count`).

## Also exported

`PlayToggle` (the play/pause control the row and card share; `touch` picks Play or the rest on a touch
screen, Play by default when there is no `rest`; while loading it is `aria-disabled`, keeping focus),
`LevelBars`, `StarIcon`, `StarFillIcon`.

## App hooks (`apps/music-web/src/branded/hooks/`)

- `useQueueVerbs()` → `{ play(ids), playNext(ids), addToQueue(ids) }` (visible player from `useSharedVisiblePlayer`).
- `playModes.ts`: `trackId`, `shuffle`, `favoriteIds`, `unheardIds`, `topTrackIds(tracks, { playedOnly })`
  (Artist passes `playedOnly: true`, Release does not).
- `useDynamicQueueAction({ type, seedType?, seedId?, buttonId? })` → `{ press, start, claim, isPartyTime, gradient }`.
- `useHasIndexedMusic()` → `{ hasIndexedMusic, known }`.
