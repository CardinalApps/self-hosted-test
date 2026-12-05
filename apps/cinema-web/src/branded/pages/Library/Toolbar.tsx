import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, MouseEvent } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { Icon, XIcon } from '@cardinalapps/branding/icon'
import { Input } from '@cardinalapps/branding/input'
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
  popout; Search opens a field under the toolbar in place of the TV's text entry; Reset puts every
  filter back.
*/
export const Toolbar = ({ kind, filters, genres, unsortedCount, onChange }: ToolbarProps) => {
  const t = useStrings(strings)
  const openSheet = useOptionsSheet()
  const [searching, setSearching] = useState(false)
  const searchButton = useRef<HTMLButtonElement>(null)

  const unsortedLabel = unsortedCount < 0 ? t('library.view.unsorted') : t('library.view.unsorted-count', { count: withCommas(unsortedCount) })
  const titlesLabel = t(kind === 'movies' ? 'library.view.movies' : 'library.view.tv')
  const sortLabel = (id: string) => t.dynamic(`library.sort.${id}`, id)
  const apply = (next: Partial<Filters>) => onChange({ ...filters, ...next })

  const label: Record<ToolId, string> = {
    sort: t('library.sort', { label: sortLabel(sortOf(kind, filters.sort).id) }),
    genre: filters.genre === 'any' ? t('library.genre.any') : genres.find((genre) => genre.id === filters.genre)?.name ?? t('library.genre.title'),
    watched: t(`library.watched.${filters.watched}`),
    view: t('library.view', { label: filters.view === 'unsorted' ? unsortedLabel : titlesLabel }),
    search: filters.q ? t('library.search.active', { q: filters.q }) : t('library.search'),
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
    search: () => setSearching((was) => !was),
    reset: () => {
      setSearching(false)
      onChange(DEFAULT_FILTERS)
    },
  }

  const closeSearch = () => {
    setSearching(false)
    searchButton.current?.focus()
  }

  return (
    <div className="flex flex-col gap-s">
      <div role="toolbar" aria-label={t('library.toolbar')} className="-mx-s -my-xs flex items-center gap-xs overflow-x-auto px-s py-xs [scrollbar-width:none] md:mx-0 md:my-0 md:flex-wrap md:gap-xs md:overflow-visible md:p-0 [&::-webkit-scrollbar]:hidden">
        {TOOLS[kind].map((id) => (
          <span key={id} className="flex shrink-0 items-center gap-2xs">
            <Button
              ref={id === 'search' ? searchButton : undefined}
              intent="secondary"
              size="sm"
              disabled={isDisabled(id, filters)}
              aria-expanded={id === 'search' ? searching : undefined}
              aria-haspopup={id === 'sort' || id === 'genre' || id === 'watched' || id === 'view' ? 'dialog' : undefined}
              onClick={press[id]}
              data-testid={`library-${id}`}
              className="max-w-full"
            >
              <span className="truncate">{label[id]}</span>
            </Button>
            {id === 'search' && filters.q && !searching && !isDisabled('search', filters) && (
              <Button intent="ghost" size="sm" aria-label={t('library.search.clear-label')} onClick={() => apply({ q: '' })} data-testid="library-search-clear">
                <Icon icon={XIcon} />
              </Button>
            )}
          </span>
        ))}
      </div>
      {searching && (
        <SearchForm
          kind={kind}
          initial={filters.q}
          onSubmit={(q) => {
            closeSearch()
            if (q !== filters.q) apply({ q })
          }}
          onClear={() => {
            closeSearch()
            if (filters.q) apply({ q: '' })
          }}
          onCancel={closeSearch}
        />
      )}
    </div>
  )
}

type SearchFormProps = {
  kind: LibraryKind,
  initial: string,
  onSubmit: (q: string) => void,
  onClear: () => void,
  onCancel: () => void,
}

// The TV's Search dialog, inline: the field, then Search, Clear and Cancel. Esc cancels.
const SearchForm = ({ kind, initial, onSubmit, onClear, onCancel }: SearchFormProps) => {
  const t = useStrings(strings)
  const [text, setText] = useState(initial)
  const field = useRef<HTMLInputElement>(null)

  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit(text.trim())
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  return (
    <form role="search" onSubmit={submit} onKeyDown={onKeyDown} className="flex max-w-[40rem] flex-col gap-xs md:flex-row md:items-end md:gap-s">
      <div className="min-w-0 flex-1">
        <Input
          ref={field}
          type="search"
          label={t(kind === 'movies' ? 'library.search.movies' : 'library.search.tv')}
          value={text}
          onChange={(event) => setText(event.target.value)}
          autoComplete="off"
          enterKeyHint="search"
          data-testid="library-search-input"
        />
      </div>
      <div className="flex gap-xs">
        <Button type="submit" intent="primary" size="md" data-testid="library-search-submit">{t('library.search.submit')}</Button>
        {(text || initial) && (
          <Button type="button" intent="secondary" size="md" onClick={onClear} data-testid="library-search-clear">{t('library.search.clear')}</Button>
        )}
        <Button type="button" intent="ghost" size="md" onClick={onCancel} data-testid="library-search-cancel">{t('library.search.cancel')}</Button>
      </div>
    </form>
  )
}
