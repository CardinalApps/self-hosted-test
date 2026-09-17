import { pickNextUpEpisode, NextUpCandidate } from './next-up'

const episode = (
  seasonNumber: number,
  number: number,
  completed = false,
  endNumber?: number,
): NextUpCandidate => ({
  tvEpisodeId: `s${seasonNumber}e${number}`,
  seasonNumber,
  number,
  endNumber,
  completed,
})

describe('pickNextUpEpisode()', () => {
  it('returns nothing when the user has finished no episode of the show', () => {
    expect(pickNextUpEpisode([episode(1, 1), episode(1, 2)])).toBeNull()
  })

  it('returns the episode after the one that was finished', () => {
    const next = pickNextUpEpisode([episode(1, 1, true), episode(1, 2), episode(1, 3)])
    expect(next?.tvEpisodeId).toBe('s1e2')
  })

  it('follows the furthest finished episode, not the most recent one', () => {
    const next = pickNextUpEpisode([
      episode(1, 1, true),
      episode(1, 2, true),
      episode(1, 3, true),
      episode(1, 4),
      episode(1, 5),
    ])
    expect(next?.tvEpisodeId).toBe('s1e4')
  })

  it('crosses into the next season when a season is finished', () => {
    const next = pickNextUpEpisode([episode(1, 1, true), episode(1, 2, true), episode(2, 1)])
    expect(next?.tvEpisodeId).toBe('s2e1')
  })

  it('counts a file that covers two episodes as both of them', () => {
    const next = pickNextUpEpisode([
      episode(1, 4, true),
      episode(1, 5, true, 6),
      episode(1, 7),
    ])
    expect(next?.tvEpisodeId).toBe('s1e7')
  })

  it('skips a separate row for an episode a finished span already covered', () => {
    const next = pickNextUpEpisode([
      episode(1, 5, true, 6),
      episode(1, 6),
      episode(1, 7),
    ])
    expect(next?.tvEpisodeId).toBe('s1e7')
  })

  it('never offers a special as the next episode', () => {
    const next = pickNextUpEpisode([episode(1, 1, true), episode(0, 1), episode(1, 2)])
    expect(next?.tvEpisodeId).toBe('s1e2')
  })

  it('ignores specials when deciding whether anything was finished', () => {
    expect(pickNextUpEpisode([episode(0, 1, true), episode(1, 1)])).toBeNull()
  })

  it('skips an episode the user finished ahead of the gap', () => {
    const next = pickNextUpEpisode([
      episode(1, 1, true),
      episode(1, 2),
      episode(1, 3, true),
      episode(1, 4),
    ])
    expect(next?.tvEpisodeId).toBe('s1e4')
  })

  it('returns nothing when the show is finished', () => {
    expect(pickNextUpEpisode([episode(1, 1, true), episode(1, 2, true)])).toBeNull()
  })

  it('accepts episodes in any order', () => {
    const next = pickNextUpEpisode([episode(2, 1), episode(1, 2), episode(1, 1, true)])
    expect(next?.tvEpisodeId).toBe('s1e2')
  })
})
