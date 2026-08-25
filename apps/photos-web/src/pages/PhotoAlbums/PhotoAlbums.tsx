import { useEffect } from 'react'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import CreateSomething from '@cardinalapps/ui/src/components/interaction/CreateSomething'
import HasCapabilities from '@cardinalapps/ui/src/components/layout/HasCapabilities'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'

import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { toastActions } from '@cardinalapps/ui/src/store/slices/toast'
import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import {
  PhotoAlbumsOrderBy,
  useCreatePhotoAlbumMutation,
} from '@cardinalapps/ui/src/store/apis/photoAlbums'

import PhotoAlbumsInfiniteScroll from './PhotoAlbumsInfiniteScroll'

import i18n from './i18n.json'

import './styles.css'

const TOOLBAR_NAME = 'photo-albums-toolbar'
const VIRTUAL_VIEW_NAME = 'photo-albums-page'

// Reads the album-flavoured OrderBy labels instead of the media-library ones.
const ORDER_BY_CONTEXT = 'photo-albums'

function PhotoAlbumsPage() {
  const dispatch = useAppDispatch()
  const { lang } = useAppSelector(settingsSelectors.current)
  const [createPhotoAlbum, createPhotoAlbumResult] = useCreatePhotoAlbumMutation()

  const handleCreateSubmit = (name: string) => {
    if (typeof name === 'string' && name.trim()) {
      createPhotoAlbum({ name: name.trim() })
    }
  }

  useEffect(() => {
    if (createPhotoAlbumResult.isSuccess) {
      dispatch(toastActions.addToQueue({
        ttl: 4000,
        title: i18n['create-album.success'][lang].replace('{name}', createPhotoAlbumResult.data?.name),
        type: 'success',
      }))
    } else if (createPhotoAlbumResult.isError) {
      dispatch(toastActions.addToQueue({
        ttl: 5000,
        title: i18n['create-album.error'][lang],
        type: 'danger',
      }))
    }
  }, [createPhotoAlbumResult])

  return (
    <AppPage
      className="photo-albums"
      layout={PAGE_LAYOUT.virtual}
      pageTitle={i18n['title'][lang]}
      restoreScrollPoint={false}
      capabilities={['PhotoAlbums.Read']}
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
                slug: 'order',
                render: ToolbarItem.ORDER,
              },
              {
                slug: 'orderBy',
                render: ToolbarItem.ORDERBY,
                context: ORDER_BY_CONTEXT,
                initialValue: 'createdAt',
                options: [
                  'createdAt',
                  'modifiedAt',
                  'takenAt',
                ] as PhotoAlbumsOrderBy[],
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
      <HasCapabilities capabilities={['PhotoAlbums.Create']}>
        <div className="photo-albums-create" data-testid="photo-albums-create">
          <CreateSomething
            fieldLabel={i18n['create-album.name'][lang]}
            submitLabel={i18n['create-album.submit'][lang]}
            placeholder={i18n['create-album.placeholder'][lang]}
            rtkResult={createPhotoAlbumResult}
            onSubmit={handleCreateSubmit}
          />
        </div>
      </HasCapabilities>
      <PhotoAlbumsInfiniteScroll
        virtualViewName={VIRTUAL_VIEW_NAME}
        toolbarName={TOOLBAR_NAME}
      />
    </AppPage>
  )
}

export default PhotoAlbumsPage
