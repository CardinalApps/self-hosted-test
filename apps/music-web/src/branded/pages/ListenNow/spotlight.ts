import type { Strings } from '@cardinalapps/ui/src/hooks/useStrings'
import type { MusicSpotlightReasonType } from '@cardinalapps/ui/src/store/apis/recommendations'

import { ARTIST_REASONS, RELEASE_REASONS, reasonKind, TRACK_REASONS } from '../../../pages/ListenNow/items/useSpotlights'
import type { SpotlightStat } from '../../../pages/ListenNow/items/useSpotlights'
import type strings from './i18n'

export type SpotlightKind = 'artist' | 'release' | 'track'

type T = Strings<typeof strings>

const KNOWN: Record<SpotlightKind, readonly string[]> = { artist: ARTIST_REASONS, release: RELEASE_REASONS, track: TRACK_REASONS }

// Why the server picked it, in one sentence.
export const reasonSentence = (t: T, kind: SpotlightKind, reason: MusicSpotlightReasonType) => (
  t.dynamic(`listen-now.${kind}.reason.${reasonKind(reason, KNOWN[kind])}`, '', { track: reason.trackTitle ?? '{track}' })
)

// The stats line: "4 releases · 36 tracks · 12 plays".
export const statsLine = (t: T, stats: SpotlightStat[]) => stats
  .map(({ kind, num }) => t.dynamic(`listen-now.stat.${kind}.${num === 1 ? 'one' : 'other'}`, '', { num }))
  .join(' · ')
