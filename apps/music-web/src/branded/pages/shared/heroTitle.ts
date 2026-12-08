import { pageTitle } from '@cardinalapps/ui/shell/Page'

const LONG = 28

/*
  The display line of an artist or release page. A long name steps down a size so it keeps to two
  lines and leaves the cover and actions where they sit; past two lines it is clipped, and the
  element's `title` carries all of it.
*/
export const heroTitle = (text: string) => (text.length > LONG
  ? 'm-0 min-w-0 text-text type-title md:type-heading text-balance line-clamp-2'
  : `${pageTitle} line-clamp-2`)
