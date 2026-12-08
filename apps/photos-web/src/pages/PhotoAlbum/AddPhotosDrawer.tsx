import { useState } from 'react'
import clsx from 'clsx'

import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import Loading from '@cardinalapps/ui/src/components/layout/Loading'
import SelectContent from '@cardinalapps/ui/src/components/interaction/SelectContent'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { usePhotoThumbnails } from '@cardinalapps/ui/src/hooks/usePhotoThumbnails'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import {
  PhotoType,
  useGetInfinitePhotosInfiniteQuery,
} from '@cardinalapps/ui/src/store/apis/photos'

import i18n from './i18n.json'

// Albums are small-scale, so the picker offers a generous window of recent
// photos rather than the whole library. `Load more` walks further back.
const PHOTOS_PER_PAGE = 60
const PICKER_THUMBNAIL_SIZE = 'small_nocrop'

type AddPhotosDrawerProps = {
  isAdding: boolean,
  onClose: () => void,
  onSubmit: (photoIds: number[]) => void,
}

type PhotoPickerTileProps = {
  photo: PhotoType,
  selected: boolean,
  onToggle: (photoId: number) => void,
}

function PhotoPickerTile({ photo, selected, onToggle }: PhotoPickerTileProps) {
  const srcs = usePhotoThumbnails(photo?.id ? [{ photoId: photo.id }] : [], PICKER_THUMBNAIL_SIZE)
  const src = photo?.id ? srcs[String(photo.id)] : undefined

  return (
    <div
      className={clsx('photo-picker-tile', selected && 'selected')}
      data-testid="photo-picker-tile"
      data-photo-id={photo?.id}
      data-selected={selected ? 'true' : 'false'}
    >
      <SelectContent
        name={String(photo?.id)}
        show={true}
        selected={selected}
        onSelect={() => onToggle(photo?.id)}
        onDeselect={() => onToggle(photo?.id)}
      >
        {src
          ? <img className="photo-picker-tile-photo" src={src} alt="" loading="lazy" />
          : <div className="photo-picker-tile-photo checkered" />
        }
      </SelectContent>
    </div>
  )
}

/**
 * Picks photos out of the library to put into the album.
 *
 * A plain paged grid rather than the virtualized one the page itself uses:
 * the picker is a short-lived side panel over a small-scale feature, and its
 * selection has to survive paging, which the virtual layout's windowing makes
 * needlessly awkward.
 */
function AddPhotosDrawer({ isAdding, onClose, onSubmit }: AddPhotosDrawerProps) {
  const { lang } = useAppSelector(settingsSelectors.current)
  const [selectedIds, setSelectedIds] = useState<number[]>([])

  const {
    data,
    isLoading,
    isSuccess,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useGetInfinitePhotosInfiniteQuery(
    { orderBy: 'takenAt', order: 'DESC' },
    { initialPageParam: { take: PHOTOS_PER_PAGE, skip: 0 } },
  )

  const photos = (data?.pages || []).flatMap((page) => page[0]) as PhotoType[]
  const total = data?.pages?.[0]?.[1] || 0

  const toggle = (photoId: number) => {
    setSelectedIds((current) => current.includes(photoId)
      ? current.filter((id) => id !== photoId)
      : [...current, photoId],
    )
  }

  const submitLabel = selectedIds.length
    ? i18n['add.submit'][lang].replace('{count}', formatWithCommas(selectedIds.length))
    : i18n['add.submit-empty'][lang]

  return (
    <Drawer
      className="add-photos-drawer"
      width="xl"
      title={i18n['add.drawer-title'][lang]}
      subtitle={i18n['add.drawer-subtitle'][lang]}
      onClose={onClose}
    >
      <div className="add-photos-drawer-body" data-testid="add-photos-drawer">
        {isLoading && <Loading />}

        {isSuccess && !total && (
          <div className="add-photos-empty" data-testid="add-photos-empty">
            <p>{i18n['add.empty-title'][lang]}</p>
            <p>{i18n['add.empty-message'][lang]}</p>
          </div>
        )}

        <div className="photo-picker-grid" data-testid="photo-picker-grid">
          {photos.map((photo) => (
            <PhotoPickerTile
              key={`picker-${photo?.id}`}
              photo={photo}
              selected={selectedIds.includes(photo?.id)}
              onToggle={toggle}
            />
          ))}
        </div>

        {hasNextPage && (
          <div className="add-photos-more">
            <Button
              disabled={isFetchingNextPage}
              data-testid="photo-picker-load-more"
              onClick={() => fetchNextPage()}
            >
              {`${formatWithCommas(photos.length)} / ${formatWithCommas(total)}`}
            </Button>
          </div>
        )}
      </div>

      <div className="add-photos-drawer-actions">
        <Button
          solid={true}
          disabled={!selectedIds.length || isAdding}
          data-testid="add-photos-submit"
          onClick={() => onSubmit(selectedIds)}
        >
          {submitLabel}
        </Button>
      </div>
    </Drawer>
  )
}

export default AddPhotosDrawer
