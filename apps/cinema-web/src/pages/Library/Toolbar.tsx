import type { MouseEvent } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { useOptionsSheet } from '@cardinalapps/ui/forms/OptionsSheet'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { DEFAULT_FILTERS, isDisabled, SORTS, sortOf, TOOLS } from './config'
import type { Filters, LibraryKind, ToolId } from './config'
import strings from './i18n'

export type ToolbarProps = {
  kind: LibraryKind,
  filters: Filters,
  genres: { id: string, name: string }[],
  // -1 until the counts answer.
  unsortedCount: number,
  onChange: (filters: Filters) => void,
}

const withCommas = (n: number) => n.toLocaleString('en-US')

/*
  The TV's toolbar of buttons over the grid. Sort, Genre, Show (watched) and View open the options
  popout; Reset puts every filter back. The TV's Search isn't here: `?q=` in the address still
  narrows the grid, and Reset clears it.
*/
export const Toolbar = ({ kind, filters, genres, unsortedCount, onChange }: ToolbarProps) => {
  const t = useStrings(strings)
  const openSheet = useOptionsSheet()

  const unsortedLabel = unsortedCount < 0 ? t('library.view.unsorted') : t('library.view.unsorted-count', { count: withCommas(unsortedCount) })
  const titlesLabel = t(kind === 'movies' ? 'library.view.movies' : 'library.view.tv')
  const sortLabel = (id: string) => t.dynamic(`library.sort.${id}`, id)
  const apply = (next: Partial<Filters>) => onChange({ ...filters, ...next })

  const label: Record<ToolId, string> = {
    sort: t('library.sort', { label: sortLabel(sortOf(kind, filters.sort).id) }),
    genre: filters.genre === 'any' ? t('library.genre.any') : genres.find((genre) => genre.id === filters.genre)?.name ?? t('library.genre.title'),
    watched: t(`library.watched.${filters.watched}`),
    view: t('library.view', { label: filters.view === 'unsorted' ? unsortedLabel : titlesLabel }),
    reset: t('library.reset'),
  }

  const press: Record<ToolId, (event: MouseEvent<HTMLButtonElement>) => void> = {
    sort: (event) => openSheet({
      id: 'sort',
      title: t('library.sort.title'),
      options: SORTS[kind].map((sort) => ({ id: sort.id, label: sortLabel(sort.id) })),
      selectedId: filters.sort,
    }, (id) => { if (id !== filters.sort) apply({ sort: sortOf(kind, id).id }) }, event),
    genre: (event) => openSheet({
      id: 'genre',
      title: t('library.genre.title'),
      options: [{ id: 'all', label: t('library.genre.any') }, ...genres.map((genre) => ({ id: genre.id, label: genre.name }))],
      selectedId: filters.genre === 'any' ? 'all' : filters.genre,
    }, (id) => {
      const genre = id === 'all' ? 'any' : id
      if (genre !== filters.genre) apply({ genre })
    }, event),
    watched: (event) => openSheet({
      id: 'watched',
      title: t('library.watched.title'),
      options: (['any', 'watched', 'unwatched'] as const).map((id) => ({ id, label: t(`library.watched.${id}`) })),
      selectedId: filters.watched,
    }, (id) => { if (id !== filters.watched) apply({ watched: id as Filters['watched'] }) }, event),
    view: (event) => openSheet({
      id: 'view',
      title: t('library.view.title'),
      options: [
        { id: 'movies', label: titlesLabel },
        { id: 'unsorted', label: unsortedLabel, detail: t('library.view.unsorted.detail') },
      ],
      selectedId: filters.view === 'unsorted' ? 'unsorted' : 'movies',
    }, (id) => {
      const view = id === 'unsorted' ? 'unsorted' : 'titles'
      if (view !== filters.view) apply({ view })
    }, event),
    reset: () => onChange(DEFAULT_FILTERS),
  }

  return (
    <div role="toolbar" aria-label={t('library.toolbar')} className="-mx-s -my-xs flex items-center gap-xs overflow-x-auto px-s py-xs [scrollbar-width:none] md:mx-0 md:my-0 md:flex-wrap md:gap-xs md:overflow-visible md:p-0 [&::-webkit-scrollbar]:hidden">
      {TOOLS[kind].map((id) => (
        <Button
          key={id}
          intent="secondary"
          size="sm"
          disabled={isDisabled(id, filters)}
          aria-haspopup={id === 'reset' ? undefined : 'dialog'}
          onClick={press[id]}
          data-testid={`library-${id}`}
          className="max-w-full shrink-0"
        >
          <span className="truncate">{label[id]}</span>
        </Button>
      ))}
    </div>
  )
}
