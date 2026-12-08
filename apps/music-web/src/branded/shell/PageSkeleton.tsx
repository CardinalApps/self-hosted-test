import { Skeleton } from '@cardinalapps/branding/skeleton'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { pageMeasure } from '@cardinalapps/ui/shell/Page'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from '../i18n'

const TILES = ['a', 'b', 'c', 'd', 'e', 'f']

// A page on its way: the title's line and a row of artwork, where they will be.
const PageSkeleton = () => {
  const t = useStrings(strings)

  return (
    <div data-testid="page-skeleton" role="status" aria-busy="true" aria-label={t('branded.loading')} className={`flex flex-col gap-l pt-m pb-xl ${pageMeasure} ${gutter}`}>
      <Skeleton className="block h-[1.2em] w-[10ch] type-heading md:type-display-m" />
      <div className="grid grid-cols-2 gap-m md:grid-cols-4 xl:grid-cols-6">
        {TILES.map((tile, at) => (
          <div key={tile} className={`flex flex-col gap-2xs ${at >= 2 ? 'max-md:hidden' : ''} ${at >= 4 ? 'max-xl:hidden' : ''}`}>
            <Skeleton className="block aspect-square w-full" />
            <Skeleton className="block h-[1lh] w-3/4 type-body" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default PageSkeleton
