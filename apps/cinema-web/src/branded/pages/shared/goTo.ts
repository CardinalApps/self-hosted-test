import { useCallback } from 'react'
import { generatePath, useNavigate } from 'react-router-dom'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import * as routes from '../../../routes'
import strings from './i18n'

// The title a viewing or a next-up is of. A movie or episode deleted from the library leaves its id empty.
export type GoToTarget = { movieId?: string | null, episodeId?: string | null, showId?: string | null }

export type GoToId = 'go-to-movie' | 'go-to-episode' | 'go-to-show'

// The pages a title's options can open, in the options' order: its movie, or its episode and then its show.
export const goToPages = ({ movieId, episodeId, showId }: GoToTarget): { id: GoToId, to: string }[] => [
  ...(movieId ? [{ id: 'go-to-movie' as const, to: generatePath(routes.MOVIE, { id: movieId }) }] : []),
  ...(episodeId ? [{ id: 'go-to-episode' as const, to: generatePath(routes.EPISODE, { id: episodeId }) }] : []),
  ...(showId ? [{ id: 'go-to-show' as const, to: generatePath(routes.SHOW, { id: showId }) }] : []),
]

const LABEL: Record<GoToId, string> = { 'go-to-movie': 'go-to.movie', 'go-to-episode': 'go-to.episode', 'go-to-show': 'go-to.show' }

/*
  The "Go to movie / episode / show" items of an options popout, as Continue Watching and History
  offer them, and what picking one does: `go` answers whether the pick was one of them.
*/
export const useGoTo = () => {
  const t = useStrings(strings)
  const navigate = useNavigate()

  const options = useCallback((target: GoToTarget) => goToPages(target).map((page) => ({ id: page.id, label: t(LABEL[page.id]) })), [t])
  const go = useCallback((target: GoToTarget, picked: string) => {
    const page = goToPages(target).find((each) => each.id === picked)
    if (page) navigate(page.to)
    return !!page
  }, [navigate])

  return { options, go }
}
