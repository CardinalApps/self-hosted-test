import { useEffect, useState } from 'react'
import clsx from 'clsx'

import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Card from '@cardinalapps/ui/src/components/layout/Card'
import H2 from '@cardinalapps/ui/src/components/typography/H2'
import HasCapabilities from '@cardinalapps/ui/src/components/layout/HasCapabilities'
import TextInput from '@cardinalapps/ui/src/components/forms/TextInput'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { formatBytes, formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import { formatShortDate } from '@cardinalapps/ui/src/lib/formatting/time'
import type { PhotoAlbumType } from '@cardinalapps/ui/src/store/apis/photoAlbums'

import i18n from './i18n.json'

type PhotoAlbumHeroProps = {
  album?: PhotoAlbumType,
  /** Object URL for the featured photo, when the album has one. */
  coverSrc?: string,
  renameIsLoading: boolean,
  renameSucceededAt?: number,
  onRename: (name: string) => void,
  onAddPhotos: () => void,
  onDelete: () => void,
}

/**
 * The album's cover, name and metadata.
 */
function PhotoAlbumHero({
  album,
  coverSrc,
  renameIsLoading,
  renameSucceededAt,
  onRename,
  onAddPhotos,
  onDelete,
}: PhotoAlbumHeroProps) {
  const { lang, enable_glass } = useAppSelector(settingsSelectors.current)
  const [renaming, setRenaming] = useState(false)
  const [draftName, setDraftName] = useState('')

  useEffect(() => {
    if (renameSucceededAt) setRenaming(false)
  }, [renameSucceededAt])

  const startRenaming = () => {
    setDraftName(album?.name || '')
    setRenaming(true)
  }

  const submitRename = () => {
    const trimmed = draftName.trim()
    if (trimmed && trimmed !== album?.name) {
      onRename(trimmed)
    } else {
      setRenaming(false)
    }
  }

  const numEntries = album?.numEntries || 0
  const countLabel = numEntries === 1
    ? i18n['meta.num-photos.singular'][lang]
    : i18n['meta.num-photos.plural'][lang]

  return (
    <Card
      className={clsx('album-hero-card', enable_glass && 'glass')}
      padding="thin"
    >
      <div className="album-hero-cols" data-testid="album-hero">
        <div className="album-hero-artwork" data-testid="album-hero-artwork">
          {coverSrc
            ? <img src={coverSrc} alt={i18n['hero.artwork-alt'][lang]} />
            : <div className="checkered" data-testid="album-hero-artwork-empty" />
          }
        </div>
        <div className="album-hero-meta">
          {renaming
            ? (
              <div className="album-hero-rename" data-testid="album-rename-form">
                <TextInput
                  name="album-name"
                  value={draftName}
                  disabled={renameIsLoading}
                  onChange={setDraftName}
                  onEnter={submitRename}
                />
                <Button
                  solid={true}
                  disabled={renameIsLoading || !draftName.trim()}
                  data-testid="album-rename-save"
                  onClick={submitRename}
                >
                  {i18n['actions.rename-save'][lang]}
                </Button>
                <Button
                  textual={true}
                  disabled={renameIsLoading}
                  data-testid="album-rename-cancel"
                  onClick={() => setRenaming(false)}
                >
                  {i18n['actions.rename-cancel'][lang]}
                </Button>
              </div>
            )
            : (
              <div data-testid="album-name">
                <H2 className="album-hero-name">{album?.name}</H2>
              </div>
            )
          }

          <ul className="album-hero-facts">
            <li data-testid="album-count">
              {countLabel.replace('{count}', formatWithCommas(numEntries))}
            </li>
            {numEntries > 0 && (
              <li data-testid="album-size">{formatBytes(album?.size || 0)}</li>
            )}
            {!!album?.createdAt && (
              <li data-testid="album-created">
                {`${i18n['meta.created'][lang]} ${formatShortDate(album.createdAt, lang)}`}
              </li>
            )}
            {!!album?.updatedAt && (
              <li data-testid="album-updated">
                {`${i18n['meta.updated'][lang]} ${formatShortDate(album.updatedAt, lang)}`}
              </li>
            )}
          </ul>

          <div className="album-hero-actions">
            <HasCapabilities capabilities={['PhotoAlbums.Update']}>
              <Button
                solid={true}
                icon="fas fa-plus"
                data-testid="album-add-photos"
                onClick={onAddPhotos}
              >
                {i18n['actions.add-photos'][lang]}
              </Button>
              {!renaming && (
                <Button
                  icon="fas fa-pen"
                  data-testid="album-rename"
                  onClick={startRenaming}
                >
                  {i18n['actions.rename'][lang]}
                </Button>
              )}
            </HasCapabilities>
            <HasCapabilities capabilities={['PhotoAlbums.Delete']}>
              <Button
                icon="fas fa-trash"
                color="danger"
                data-testid="album-delete"
                onClick={onDelete}
              >
                {i18n['actions.delete'][lang]}
              </Button>
            </HasCapabilities>
          </div>
        </div>
      </div>
    </Card>
  )
}

export default PhotoAlbumHero
