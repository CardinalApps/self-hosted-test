import { useContext, useEffect, useState } from 'react'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'
import type { NetworkError } from '@cardinalapps/ui/src/components/layout/AccessError/AccessError'

import { RouterContext } from '@cardinalapps/ui/src/context/router'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useCoverColors } from '@cardinalapps/ui/src/hooks/useCoverColors'
import { usePhotoThumbnails } from '@cardinalapps/ui/src/hooks/usePhotoThumbnails'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { toastActions } from '@cardinalapps/ui/src/store/slices/toast'
import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { PhotoRoutes } from '@cardinalapps/ui/src/lib/net/router'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import {
  PhotoAlbumEntryType,
  useAddPhotoAlbumEntriesMutation,
  useDeletePhotoAlbumMutation,
  useGetPhotoAlbumEntriesQuery,
  useGetPhotoAlbumQuery,
  useRemovePhotoAlbumEntriesMutation,
  useSetFeaturedPhotoMutation,
  useUpdatePhotoAlbumMutation,
} from '@cardinalapps/ui/src/store/apis/photoAlbums'

import AddPhotosDrawer from './AddPhotosDrawer'
import PhotoAlbumEntriesGrid from './PhotoAlbumEntriesGrid'
import PhotoAlbumHero from './PhotoAlbumHero'

import i18n from './i18n.json'

import './styles.css'

const TOOLBAR_NAME = 'photo-album-toolbar'
const VIRTUAL_VIEW_NAME = 'photo-album-page'
const COVER_THUMBNAIL_SIZE = 'medium_nocrop'

function PhotoAlbumPage() {
  const dispatch = useAppDispatch()
  const { useParams, navigate } = useContext(RouterContext)
  const params = useParams()
  const photoAlbumId = params?.id as string
  const { lang } = useAppSelector(settingsSelectors.current)

  // Selection is keyed by photo row id: that is what both the remove-entries
  // and set-featured endpoints address, so nothing has to be mapped at submit.
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<number[]>([])
  const [showAddPhotos, setShowAddPhotos] = useState(false)
  const [showConfirmDelete, setShowConfirmDelete] = useState(false)
  // Kept so the confirmation toast can still name the album after its row,
  // and the query that read it, are gone.
  const [deletedName, setDeletedName] = useState('')

  const [renameAlbum, renameResult] = useUpdatePhotoAlbumMutation()
  const [deleteAlbum, deleteResult] = useDeletePhotoAlbumMutation()
  const [addEntries, addResult] = useAddPhotoAlbumEntriesMutation()
  const [removeEntries, removeResult] = useRemovePhotoAlbumEntriesMutation()
  const [setFeatured, featuredMutationResult] = useSetFeaturedPhotoMutation()

  // Deleting the album invalidates the tag every query on this page provides,
  // so without this they all refetch a row that is already gone and toast
  // three 404s over the top of the success message.
  const isDeleting = deleteResult.isLoading || deleteResult.isSuccess

  const {
    data: album,
    isLoading,
    error,
  } = useGetPhotoAlbumQuery({ photoAlbumId }, { skip: isDeleting, refetchOnMountOrArgChange: true })

  // Nothing else is worth asking for until the album is known to exist. An
  // unknown id would otherwise 404 three times over and toast about each one.
  const albumExists = !error && !!album && !isDeleting

  // The cover is the album's featured entry. It rides its own query so that
  // the hero doesn't have to wait for — or live inside — the virtualized grid,
  // whose window may not contain the featured photo at all.
  const { data: featuredResult } = useGetPhotoAlbumEntriesQuery(
    { photoAlbumId, featured: true, take: 1, skip: 0, order: 'DESC', joinPhotoAlbum: false },
    { skip: !albumExists },
  )
  const featuredEntry = (featuredResult?.[0]?.[0] || undefined) as PhotoAlbumEntryType | undefined
  const featuredPhotoId = featuredEntry?.photo?.id
  const coverSrcs = usePhotoThumbnails(
    featuredPhotoId ? [{ photoId: featuredPhotoId }] : [],
    COVER_THUMBNAIL_SIZE,
  )
  const coverSrc = featuredPhotoId ? coverSrcs[String(featuredPhotoId)] : undefined
  const coverColors = useCoverColors(coverSrc)

  const toggleSelected = (photoId: number) => {
    setSelectedPhotoIds((current) => current.includes(photoId)
      ? current.filter((id) => id !== photoId)
      : [...current, photoId],
    )
  }

  const handleRemoveSelected = () => {
    if (selectedPhotoIds.length) {
      removeEntries({ id: photoAlbumId, photos: selectedPhotoIds })
    }
  }

  const handleAddPhotos = (photoIds: number[]) => {
    addEntries({ id: photoAlbumId, photos: photoIds })
  }

  // Undefined rather than 0: the toolbar's selection item draws its count,
  // deselect and delete controls for any number it is handed, including none.
  const numItemsSelected = selectedPhotoIds.length || undefined

  useEffect(() => {
    if (renameResult.isSuccess) {
      dispatch(toastActions.addToQueue({
        ttl: 4000,
        title: i18n['rename.success'][lang].replace('{name}', renameResult.data?.name || ''),
        type: 'success',
      }))
    } else if (renameResult.isError) {
      dispatch(toastActions.addToQueue({
        ttl: 5000,
        title: i18n['rename.error'][lang],
        type: 'danger',
      }))
    }
  }, [renameResult.isSuccess, renameResult.isError])

  useEffect(() => {
    if (deleteResult.isSuccess) {
      dispatch(toastActions.addToQueue({
        ttl: 4000,
        title: i18n['delete.success'][lang].replace('{name}', deletedName),
        type: 'success',
      }))
      navigate(PhotoRoutes.photo_albums)
    } else if (deleteResult.isError) {
      setShowConfirmDelete(false)
      dispatch(toastActions.addToQueue({
        ttl: 5000,
        title: i18n['delete.error'][lang],
        type: 'danger',
      }))
    }
  }, [deleteResult.isSuccess, deleteResult.isError])

  useEffect(() => {
    if (addResult.isSuccess) {
      const { added = 0, skipped = 0 } = addResult.data || {}
      const title = !added
        ? i18n['add.none-added'][lang]
        : skipped
          ? i18n['add.success-skipped'][lang]
            .replace('{count}', formatWithCommas(added))
            .replace('{skipped}', formatWithCommas(skipped))
          : i18n['add.success'][lang].replace('{count}', formatWithCommas(added))

      dispatch(toastActions.addToQueue({
        ttl: 4000,
        title,
        type: added ? 'success' : 'warning',
      }))
      setShowAddPhotos(false)
    } else if (addResult.isError) {
      dispatch(toastActions.addToQueue({
        ttl: 5000,
        title: i18n['add.error'][lang],
        type: 'danger',
      }))
    }
  }, [addResult.isSuccess, addResult.isError])

  useEffect(() => {
    if (removeResult.isSuccess) {
      const removed = removeResult.data?.removed || 0
      const template = removed === 1
        ? i18n['remove.success.singular'][lang]
        : i18n['remove.success.plural'][lang]

      dispatch(toastActions.addToQueue({
        ttl: 4000,
        title: template.replace('{count}', formatWithCommas(removed)),
        type: 'success',
      }))
      setSelectedPhotoIds([])
    } else if (removeResult.isError) {
      dispatch(toastActions.addToQueue({
        ttl: 5000,
        title: i18n['remove.error'][lang],
        type: 'danger',
      }))
    }
  }, [removeResult.isSuccess, removeResult.isError])

  useEffect(() => {
    if (featuredMutationResult.isSuccess) {
      dispatch(toastActions.addToQueue({
        ttl: 4000,
        title: i18n['featured.success'][lang],
        type: 'success',
      }))
    } else if (featuredMutationResult.isError) {
      dispatch(toastActions.addToQueue({
        ttl: 5000,
        title: i18n['featured.error'][lang],
        type: 'danger',
      }))
    }
  }, [featuredMutationResult.isSuccess, featuredMutationResult.isError])

  return (
    <AppPage
      className="photo-album-page"
      layout={PAGE_LAYOUT.virtual}
      pageTitle={i18n['title'][lang]}
      showMobileTitle={false}
      restoreScrollPoint={false}
      loading={isLoading}
      networkError={error as NetworkError}
      capabilities={['PhotoAlbums.Read']}
      animatedGradientColors={coverColors}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          virtualViewName={VIRTUAL_VIEW_NAME}
          numItemsSelected={numItemsSelected}
          itemNameSingular={i18n['item-name.singular'][lang]}
          itemNamePlural={i18n['item-name.plural'][lang]}
          items={[
            [
              {
                slug: ToolbarItem.BREADCRUMBS,
                render: ToolbarItem.BREADCRUMBS,
                extra: {
                  rootLink: PhotoRoutes.photo_albums,
                  crumbs: [{ label: album?.name }],
                },
              },
            ],
            [
              {
                slug: ToolbarItem.SELECTION,
                render: ToolbarItem.SELECTION,
                extra: {
                  onClearSelection: () => setSelectedPhotoIds([]),
                  onDeleteSelection: handleRemoveSelected,
                },
              },
            ],
          ]}
        />
      )}
    >
      <div className="photo-album-body">
        <PhotoAlbumHero
          album={album}
          coverSrc={coverSrc}
          renameIsLoading={renameResult.isLoading}
          renameSucceededAt={renameResult.isSuccess ? renameResult.startedTimeStamp : undefined}
          onRename={(name) => renameAlbum({ id: photoAlbumId, name })}
          onAddPhotos={() => setShowAddPhotos(true)}
          onDelete={() => setShowConfirmDelete(true)}
        />
        {albumExists && <PhotoAlbumEntriesGrid
          photoAlbumId={photoAlbumId}
          virtualViewName={VIRTUAL_VIEW_NAME}
          toolbarName={TOOLBAR_NAME}
          selectedPhotoIds={selectedPhotoIds}
          onToggleSelected={toggleSelected}
          onSetFeatured={(photoId) => setFeatured({ id: photoAlbumId, photo: photoId })}
        />}
      </div>

      {showAddPhotos && (
        <AddPhotosDrawer
          isAdding={addResult.isLoading}
          onClose={() => setShowAddPhotos(false)}
          onSubmit={handleAddPhotos}
        />
      )}

      {showConfirmDelete && (
        <Confirm
          title={i18n['delete.confirm-title'][lang]}
          message={<p>{i18n['delete.confirm-message'][lang].replace('{name}', album?.name || '')}</p>}
          confirmButtonIsDangerous={true}
          loading={deleteResult.isLoading}
          onClose={(confirmed) => {
            if (!confirmed) return setShowConfirmDelete(false)
            setDeletedName(album?.name || '')
            deleteAlbum({ id: photoAlbumId })
          }}
        />
      )}
    </AppPage>
  )
}

export default PhotoAlbumPage
