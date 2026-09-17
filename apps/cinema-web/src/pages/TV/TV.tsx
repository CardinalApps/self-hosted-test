import { useSelector } from 'react-redux'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'
import Select from '@cardinalapps/ui/src/components/forms/Select'
import SearchBar from '@cardinalapps/ui/src/components/interaction/SearchBar'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { useGetCinemaGenresQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'

import ShowsGrid from './ShowsGrid'

import i18n from './i18n.json'
import './styles.css'

const TOOLBAR_NAME = 'cinema-shows-toolbar'
const VIRTUAL_VIEW_NAME = 'cinema-shows-page'

export const GENRE_ANY = 'any'

function TVPage() {
  const t = useStrings(i18n)
  const { [TOOLBAR_NAME]: toolbarValues } = useSelector(layoutSelectors.toolbarValues)
  const { data: genreData } = useGetCinemaGenresQuery({ take: 200, orderBy: 'name', order: 'ASC' })
  const genres = Array.isArray(genreData) ? genreData[0] : []

  return (
    <AppPage
      layout={PAGE_LAYOUT.virtual}
      pageTitle={t('title')}
      restoreScrollPoint={false}
      capabilities={['TVShows.Read']}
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
      <ShowsGrid
        virtualViewName={VIRTUAL_VIEW_NAME}
        toolbarName={TOOLBAR_NAME}
      />
    </AppPage>
  )
}

export default TVPage
