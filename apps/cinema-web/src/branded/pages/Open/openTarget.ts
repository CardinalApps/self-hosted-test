import { generatePath } from 'react-router-dom'

import * as routes from '../../../routes'

export type OpenTarget = { to: string } | { error: 'unknown-type' }

/*
  Where a link into the app goes, as the TV reads its `contentId` launch: the title's page, which
  plays it on arrival (`?play=1`) unless the link says `play=false`.
*/
export const openTarget = (params: URLSearchParams): OpenTarget => {
  const id = params.get('contentId') ?? ''
  const route = { movie: routes.MOVIE, episode: routes.EPISODE, series: routes.SHOW }[params.get('mediaType') ?? '']

  if (!id || !route) {
    return { error: 'unknown-type' }
  }

  const path = generatePath(route, { id })

  return { to: params.get('play') === 'false' ? path : `${path}?play=1` }
}
