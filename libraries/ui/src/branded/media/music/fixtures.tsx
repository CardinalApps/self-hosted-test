import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useDispatch } from 'react-redux'

import { audioActions } from '../../../store/slices/music'
import play from '../../../store/slices/music/thunks/play'
import type { PlayReturn } from '../../../store/slices/music/thunks/play'
import { settingsActions } from '../../../store/slices/settings'
import type { InfinitePages } from '../../../hooks/useVirtualRows'

// Stand-in cover art for stories and tests: a square SVG data URL, so nothing is fetched.
export const fakeCover = (hue = 24) => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">'
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 55% 58%)"/><stop offset="1" stop-color="hsl(${hue + 50} 45% 22%)"/></linearGradient></defs>`
    + '<rect width="300" height="300" fill="url(#g)"/>'
    + `<circle cx="150" cy="150" r="86" fill="none" stroke="hsl(${hue + 20} 70% 85% / 0.45)" stroke-width="18"/></svg>`

  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const titles = ['Harvest Moon', 'Blue in Green', 'Teardrop', 'Avril 14th', 'Pink Moon', 'Svefn-g-englar', 'Hyperballad', 'Windowlicker', 'Re: Stacks', 'Roygbiv', 'Holocene', 'Archangel']
export const artists = ['Neil Young', 'Miles Davis', 'Massive Attack', 'Aphex Twin', 'Nick Drake', 'Sigur Rós', 'Björk', 'Aphex Twin', 'Bon Iver', 'Boards of Canada', 'Bon Iver', 'Burial']
export const releases = ['Harvest Moon', 'Kind of Blue', 'Mezzanine', 'Drukqs', 'Pink Moon', 'Ágætis byrjun', 'Post', 'Windowlicker', 'For Emma, Forever Ago', 'Music Has the Right to Children', 'Bon Iver, Bon Iver', 'Untrue']

export const LONG_TITLE = 'The Extraordinarily Long and Winding Instrumental Reprise of the Overture (Live at the Royal Albert Hall, Remastered 2011)'

export type FakeTrack = {
  musicTrackId: string,
  title: string,
  artist: string,
  release: string,
  duration: number,
  playCount: number,
  rating: number | null,
  hue: number,
}

export const fakeTrack = (i: number): FakeTrack => ({
  musicTrackId: `track-${i}`,
  title: `${titles[i % titles.length]}${i >= titles.length ? ` ${Math.floor(i / titles.length) + 1}` : ''}`,
  artist: artists[i % artists.length],
  release: releases[i % releases.length],
  duration: 120 + ((i * 37) % 300),
  playCount: (i * 7) % 13,
  rating: i % 5 === 0 ? 1 : null,
  hue: (i * 47) % 360,
})

export const fakeTracks = (skip: number, take: number) => Array.from({ length: take }, (_, i) => fakeTrack(skip + i))

// An infinite query's data as RTK holds it: `pages` of `take` from `skip`, each `[items, total]`.
export const fakePages = <T extends object>(make: (skip: number, take: number) => T[], total: number, skips: number[], take = 40): InfinitePages<T> => ({
  pages: skips.map((skip) => [make(skip, Math.max(0, Math.min(take, total - skip))), total]),
  pageParams: skips.map((skip) => ({ skip, take })),
})

type FakePlayer = { id: string, trackId: string, state: 'playing' | 'paused' | 'loading' }

/*
  Puts players in the store as if they were playing, paused or loading these tracks, through the
  play thunk's own fulfilled action, and takes them out again. No audio: nothing mounts the engine.
*/
export const StoryPlayers = ({ players, children }: { players: FakePlayer[], children?: ReactNode }) => {
  const dispatch = useDispatch()
  const key = players.map((p) => `${p.id}:${p.trackId}:${p.state}`).join(',')

  useEffect(() => {
    const now = Date.now()
    const payload: PlayReturn = {
      create: players.map(({ id, trackId }) => ({
        trackId,
        generatedPlayerId: id,
        now,
        queue: { type: 'static', dynamicType: undefined as never, queueId: `queue-${id}` },
      })),
      resume: players.filter((p) => p.state === 'playing').map(({ id }) => ({ playerId: id, now })),
      pause: players.filter((p) => p.state === 'paused').map(({ id }) => ({ playerId: id })),
      remove: [],
    } as PlayReturn
    dispatch(play.fulfilled(payload, 'story', { trackIds: [] }))

    return () => {
      players.forEach(({ id }) => dispatch(audioActions.stop(id)))
    }
  }, [key])

  return <>{children}</>
}

// Sets rating settings for a story, and puts the defaults back after.
export const StoryRatings = ({ maxRating, half = false, children }: { maxRating: number, half?: boolean, children?: ReactNode }) => {
  const dispatch = useDispatch()

  useEffect(() => {
    dispatch(settingsActions.set({ key: 'max_rating', value: maxRating }))
    dispatch(settingsActions.set({ key: 'enable_half_ratings', value: half }))

    return () => {
      dispatch(settingsActions.set({ key: 'max_rating', value: 1 }))
      dispatch(settingsActions.set({ key: 'enable_half_ratings', value: false }))
    }
  }, [maxRating, half])

  return <>{children}</>
}
