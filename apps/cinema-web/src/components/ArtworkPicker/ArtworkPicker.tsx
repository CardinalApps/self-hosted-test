import { useState } from 'react'

import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import Tabs from '@cardinalapps/ui/src/components/interaction/Tabs'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'

import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { toastActions } from '@cardinalapps/ui/src/store/slices/toast'
import { artworkPreviewUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import {
  useGetArtworkCreditsQuery,
  useGetArtworkOptionsQuery,
  usePickArtworkMutation,
} from '@cardinalapps/ui/src/store/apis/cinemaArtwork'
import type { ArtworkOwnerRef, PickableArtworkKind } from '@cardinalapps/ui/src/store/apis/cinemaArtwork'

import i18n from './i18n.json'
import './ArtworkPicker.css'

const KINDS_BY_OWNER: Record<ArtworkOwnerRef['ownerType'], PickableArtworkKind[]> = {
  movie: ['poster', 'backdrop', 'logo', 'clearart'],
  show: ['poster', 'backdrop', 'logo', 'clearart'],
  season: ['poster'],
}

type ArtworkPickerProps = {
  owner: ArtworkOwnerRef,
  title: string,
  onClose: () => void,
}

/**
 * Browses the online artwork for one movie, show or season and picks one per kind. A pick is kept
 * through re-indexing; "Automatic" hands the kind back to the artwork jobs, which prefer files on disk.
 */
function ArtworkPicker({ owner, title, onClose }: ArtworkPickerProps) {
  const t = useStrings(i18n)
  const dispatch = useAppDispatch()
  const kinds = KINDS_BY_OWNER[owner.ownerType]
  const [kind, setKind] = useState<PickableArtworkKind>(kinds[0])

  const { data, isFetching, error } = useGetArtworkOptionsQuery({ ...owner, kind })
  const { data: credits } = useGetArtworkCreditsQuery()
  const [pickArtwork, picking] = usePickArtworkMutation()

  const pick = async (body: { catalogItemId: string } | { automatic: true }) => {
    const result = await pickArtwork({ ...owner, kind, ...body })
    if ('error' in result) {
      const message = (result.error as { data?: { message?: string } })?.data?.message
      dispatch(toastActions.addToQueue({ type: 'danger', title: t('error'), ...(message ? { body: message } : {}), ttl: 10000, showClose: true }))
    }
  }

  const providersShown = new Set(data?.options.map((option) => option.provider))
  const shownCredits = credits?.filter((credit) => providersShown.has(credit.id)) ?? []

  const emptyText = error
    ? t('empty.error')
    : data?.reason
      ? t(`empty.${data.reason}`)
      : t('empty.none')

  return (
    <Drawer width="l" title={t('title')} subtitle={title} onClose={onClose} className="artwork-picker">
      {kinds.length > 1 && (
        <Tabs
          labels={kinds.map((each) => t(`kind.${each}`))}
          onChange={(label, index) => setKind(kinds[index])}
        />
      )}

      <div className="artwork-picker__current" data-testid="artwork-picker-current">
        <span>
          {data?.current.picked
            ? t('current.picked')
            : data?.current.source === 'provider'
              ? t('current.provider')
              : data?.current.source
                ? t('current.local')
                : t('current.none')}
        </span>
        <Button
          textual
          disabled={!data?.current.picked || picking.isLoading}
          onClick={() => { pick({ automatic: true }) }}
          data-testid="artwork-picker-automatic"
        >
          {t('automatic')}
        </Button>
      </div>

      {data?.options.length ? (
        <div className={`artwork-picker__grid artwork-picker__grid--${kind}`} data-testid="artwork-picker-options">
          {data.options.map((option) => {
            const current = data.current.catalogItemId === option.id
            return (
              <button
                key={option.id}
                type="button"
                className={`artwork-picker__option${current ? ' artwork-picker__option--current' : ''}`}
                disabled={picking.isLoading || current}
                onClick={() => { pick({ catalogItemId: option.id }) }}
                data-testid="artwork-picker-option"
                data-artwork-id={option.id}
              >
                <img src={artworkPreviewUrl(option.previewUrl)} alt="" loading="lazy" />
                <span className="artwork-picker__meta">
                  {current && <Icon fa="fas fa-check" hoverType={null} />}
                  {option.language ? option.language.toUpperCase() : t('textless')}
                  {option.width && option.height ? ` · ${option.width}×${option.height}` : ''}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="artwork-picker__empty" data-testid="artwork-picker-empty">
          {isFetching ? t('loading') : emptyText}
        </p>
      )}

      {shownCredits.map((credit) => (
        <p key={credit.id} className="artwork-picker__credit">
          {credit.attribution}
          {credit.contributeUrl && (
            <>
              {' '}
              <a href={credit.contributeUrl} target="_blank" rel="noreferrer">{t('contribute').replace('{name}', credit.name)}</a>
            </>
          )}
        </p>
      ))}
    </Drawer>
  )
}

export default ArtworkPicker
