import { useCallback } from 'react'
import { useToast } from '@cardinalapps/branding/toast'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from './i18n'

/*
  Why a link into the app couldn't do what it asked, in the TV's words (its DeepLinkPage):
  - `no-movie`, `no-episode`, `no-show`: the server has nothing with the link's ID (a 400 or 404);
  - `no-file`: the movie has no file to play;
  - `nothing-to-play`: the show has no episode to play;
  - `no-episodes`: the show's episodes didn't load;
  - `failed`: any other answer, or none, which can be retried.
*/
export type LinkFailure = 'no-movie' | 'no-episode' | 'no-show' | 'no-file' | 'nothing-to-play' | 'no-episodes' | 'failed'

const BODY: Record<LinkFailure, string> = {
  'no-movie': 'open.no-movie',
  'no-episode': 'open.no-episode',
  'no-show': 'open.no-show',
  'no-file': 'open.no-file',
  'nothing-to-play': 'open.nothing-to-play',
  'no-episodes': 'open.no-episodes',
  failed: 'open.no-answer',
}

/*
  A link is `/open?contentId=<id>&mediaType=movie|episode|series[&play=false]`, which goes to
  `/movies/:id`, `/episodes/:id` or `/tv/:id` with `?play=1` unless `play=false`. A page that plays on
  arrival and can't says why with this: a toast over the page, which shows as it would have anyway,
  with Retry as its one action when trying again could help.
*/
export const useLinkFailure = () => {
  const t = useStrings(strings)
  const toast = useToast()

  return useCallback((reason: LinkFailure, retry?: () => void) => {
    toast.add({
      id: 'link-failure',
      tone: 'bad',
      title: t('open.failed'),
      body: t.dynamic(BODY[reason], ''),
      action: retry ? { label: t('open.retry'), onClick: retry } : undefined,
    })
  }, [t, toast])
}
