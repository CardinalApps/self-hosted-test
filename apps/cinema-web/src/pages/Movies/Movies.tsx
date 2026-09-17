import { useSelector } from 'react-redux'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'
import Select from '@cardinalapps/ui/src/components/forms/Select'
import SearchBar from '@cardinalapps/ui/src/components/interaction/SearchBar'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { useGetCinemaCountsQuery, useGetCinemaGenresQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'

import MoviesGrid from './MoviesGrid'

import i18n from './i18n.json'
import './styles.css'

const TOOLBAR_NAME = 'cinema-movies-toolbar'
const VIRTUAL_VIEW_NAME = 'cinema-movies-page'

export const VIEW_MOVIES = 'movies'
export const VIEW_UNSORTED = 'unsorted'
export const WATCHED_ANY = 'any'
export const WATCHED_YES = 'watched'
export const WATCHED_NO = 'unwatched'
export const GENRE_ANY = 'any'

function MoviesPage() {
  const t = useStrings(i18n)
  const { [TOOLBAR_NAME]: toolbarValues } = useSelector(layoutSelectors.toolbarValues)
  const { data: genreData } = useGetCinemaGenresQuery({ take: 200, orderBy: 'name', order: 'ASC' })
  const { data: counts } = useGetCinemaCountsQuery()
  const genres = Array.isArray(genreData) ? genreData[0] : []

  return (
    <AppPage
      layout={PAGE_LAYOUT.virtual}
      pageTitle={t('title')}
      restoreScrollPoint={false}
      capabilities={['Movies.Read']}
      showLibrarySwitcher={true}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          virtualViewName={VIRTUAL_VIEW_NAME}
          items={[
            [
              {
                slug: ToolbarItem.BREADCRUMBS,
                render: ToolbarItem.BREADCRUMBS,
              },
            ],
            [
              {
                slug: ToolbarItem.VIRTUALLAYOUT,
                render: ToolbarItem.VIRTUALLAYOUT,
              },
            ],
            [
              {
                slug: 'order',
                render: ToolbarItem.ORDER,
              },
              {
                slug: 'orderBy',
                render: ToolbarItem.ORDERBY,
                initialValue: 'title',
                options: ['title', 'year', 'createdAt'],
              },
            ],
            [
              {
                slug: 'genre',
                initialValue: GENRE_ANY,
                render: ({ onChange }) => (
                  <Select
                    name="genre"
                    size="s"
                    multi={false}
                    min={1}
                    value={(toolbarValues?.genre as string) || GENRE_ANY}
                    options={[
                      { value: GENRE_ANY, label: t('filter.genre.any') },
                      ...genres.map((genre) => ({ value: genre.cinemaGenreId, label: genre.name })),
                    ]}
                    onChange={(value) => onChange('genre', value, toolbarValues)}
                  />
                ),
              },
              {
                slug: 'watched',
                initialValue: WATCHED_ANY,
                render: ({ onChange }) => (
                  <Select
                    name="watched"
                    size="s"
                    multi={false}
                    min={1}
                    value={(toolbarValues?.watched as string) || WATCHED_ANY}
                    options={[
                      { value: WATCHED_ANY, label: t('filter.watched.any') },
                      { value: WATCHED_YES, label: t('filter.watched.yes') },
                      { value: WATCHED_NO, label: t('filter.watched.no') },
                    ]}
                    onChange={(value) => onChange('watched', value, toolbarValues)}
                  />
                ),
              },
              /* The unsorted shelf shares the grid rather than sitting under it: a virtual page
                 owns its scroll container, and a second list below it would never be reached. */
              {
                slug: 'view',
                initialValue: VIEW_MOVIES,
                render: ({ onChange }) => (
                  <Select
                    name="view"
                    size="s"
                    multi={false}
                    min={1}
                    value={(toolbarValues?.view as string) || VIEW_MOVIES}
                    options={[
                      { value: VIEW_MOVIES, label: t('view.movies') },
                      { value: VIEW_UNSORTED, label: t('view.unsorted', { count: counts?.unsorted ?? 0 }) },
                    ]}
                    onChange={(value) => onChange('view', value, toolbarValues)}
                  />
                ),
              },
            ],
            [
              {
                slug: 'q',
                render: ({ onChange }) => (
                  <SearchBar
                    value={(toolbarValues?.q as string) || ''}
                    placeholder={t('filter.search')}
                    onChange={(_event, value) => onChange('q', value, toolbarValues)}
                  />
                ),
              },
            ],
            [
              {
                slug: ToolbarItem.RESET,
                render: ToolbarItem.RESET,
              },
            ],
          ]}
        />
      )}
    >
      <MoviesGrid
        virtualViewName={VIRTUAL_VIEW_NAME}
        toolbarName={TOOLBAR_NAME}
      />
    </AppPage>
  )
}

export default MoviesPage
