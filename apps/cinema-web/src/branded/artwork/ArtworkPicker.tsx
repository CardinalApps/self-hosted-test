import { useCallback, useState } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { CheckIcon, Icon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@cardinalapps/branding/tabs'
import { useToast } from '@cardinalapps/branding/toast'
import { anchorOf, Popout } from '@cardinalapps/ui/shell/Popout'
import type { Anchor } from '@cardinalapps/ui/shell/Popout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { artworkPreviewUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import {
  useGetArtworkCreditsQuery,
  useGetArtworkOptionsQuery,
  usePickArtworkMutation,
} from '@cardinalapps/ui/src/store/apis/cinemaArtwork'
import type { ArtworkOptionsView, ArtworkOwnerRef, PickableArtworkKind } from '@cardinalapps/ui/src/store/apis/cinemaArtwork'

import strings from './i18n'

const KINDS_BY_OWNER: Record<ArtworkOwnerRef['ownerType'], PickableArtworkKind[]> = {
  movie: ['poster', 'backdrop', 'logo', 'clearart'],
  show: ['poster', 'backdrop', 'logo', 'clearart'],
  season: ['poster'],
}

const GRID: Record<PickableArtworkKind, string> = {
  poster: 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5',
  backdrop: 'grid-cols-2 md:grid-cols-3',
  logo: 'grid-cols-2 md:grid-cols-3',
  clearart: 'grid-cols-2 md:grid-cols-3',
}

const FRAME: Record<PickableArtworkKind, string> = {
  poster: 'aspect-media-poster',
  backdrop: 'aspect-media-wide',
  logo: 'aspect-media-wide',
  clearart: 'aspect-media-wide',
}

type Current = 'picked' | 'provider' | 'local' | 'none'

const currentOf = (view?: ArtworkOptionsView): Current => {
  if (view?.current.picked) return 'picked'
  if (view?.current.source === 'provider') return 'provider'
  return view?.current.source ? 'local' : 'none'
}

type Body = { catalogItemId: string } | { automatic: true }

const Choices = ({ owner, kind }: { owner: ArtworkOwnerRef, kind: PickableArtworkKind }) => {
  const t = useStrings(strings)
  const toast = useToast()
  const { data, isFetching, isLoading, error, refetch } = useGetArtworkOptionsQuery({ ...owner, kind })
  const { data: credits } = useGetArtworkCreditsQuery()
  const [pickArtwork, picking] = usePickArtworkMutation()
  const current = currentOf(data)

  const pick = async (body: Body) => {
    const result = await pickArtwork({ ...owner, kind, ...body })
    if ('error' in result) {
      const message = (result.error as { data?: { message?: string } })?.data?.message
      toast.add({ tone: 'bad', title: t('artwork.failed'), ...(message ? { body: message } : {}) })
    }
  }

  const providersShown = new Set(data?.options.map((option) => option.provider))
  const shownCredits = credits?.filter((credit) => providersShown.has(credit.id)) ?? []
  const reason = error ? 'error' : data?.reason ?? 'none'

  const options = () => {
    if (isLoading || (isFetching && !data?.options.length)) {
      return (
        <div aria-busy="true" aria-label={t('artwork.loading')} className={`grid gap-xs ${GRID[kind]}`}>
          {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className={`block rounded-thumbnail ${FRAME[kind]}`} />)}
        </div>
      )
    }

    if (!data?.options.length) {
      return (
        <div data-testid="artwork-picker-empty" data-reason={reason} className="flex flex-col items-start gap-xs rounded-card bg-ground-low p-s">
          <p className="m-0 max-w-[60ch] type-body-s text-text-body">{t(`artwork.empty.${reason}`, { example: '{tmdb-603}' })}</p>
          {(reason === 'error' || reason === 'unavailable') && (
            <Button intent="secondary" size="sm" disabled={isFetching} onClick={() => { void refetch() }} data-testid="artwork-picker-retry">
              {t('artwork.retry')}
            </Button>
          )}
        </div>
      )
    }

    return (
      <ul data-testid="artwork-picker-options" aria-label={t('artwork.options')} className={`m-0 grid list-none gap-xs p-0 ${GRID[kind]}`}>
        {data.options.map((option) => {
          const inUse = data.current.catalogItemId === option.id
          const language = option.language ? option.language.toUpperCase() : t('artwork.textless')
          const size = option.width && option.height ? `${option.width}×${option.height}` : ''
          return (
            <li key={option.id} className="min-w-0">
              <button
                type="button"
                disabled={picking.isLoading || inUse}
                aria-pressed={inUse}
                aria-label={[size ? t('artwork.option.label', { language, size }) : language, inUse ? t('artwork.option.current') : ''].filter(Boolean).join(' · ')}
                onClick={() => { void pick({ catalogItemId: option.id }) }}
                data-testid="artwork-picker-option"
                data-artwork-id={option.id}
                data-current={inUse ? '' : undefined}
                className={[
                  'group flex w-full cursor-pointer flex-col gap-2xs rounded-thumbnail border-0 bg-transparent p-0 text-start text-text outline-none',
                  'focus-visible:outline-solid focus-visible:outline-(length:--cb-interaction-focus-width) focus-visible:outline-offset-(length:--cb-interaction-focus-offset) focus-visible:outline-(color:--cb-interaction-focus-outline)',
                  'disabled:cursor-default',
                ].join(' ')}
              >
                <span className={`relative block w-full overflow-hidden rounded-thumbnail bg-ground-low ${FRAME[kind]} ${inUse ? 'outline-solid outline-2 outline-offset-2 outline-primary' : ''}`}>
                  <img src={artworkPreviewUrl(option.previewUrl)} alt="" loading="lazy" decoding="async" className={`absolute inset-0 size-full ${kind === 'poster' || kind === 'backdrop' ? 'object-cover' : 'object-contain p-2xs'} transition-opacity duration-fast group-enabled:group-hover:opacity-85`} />
                  {inUse && (
                    <span className="absolute end-2xs top-2xs grid size-[1.5rem] place-items-center rounded-circle bg-primary text-primary-foreground shadow-raised-m">
                      <Icon icon={CheckIcon} />
                    </span>
                  )}
                </span>
                <span className="flex min-w-0 flex-wrap gap-x-2xs type-body-s text-text-soft">
                  <span className="truncate">{language}</span>
                  {size && <span className="truncate tabular-nums">{size}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <div className="flex flex-col gap-s">
      <div className="flex flex-wrap items-center justify-between gap-xs">
        <p data-testid="artwork-picker-current" data-current={data || error ? current : undefined} className="m-0 type-body-s text-text-body">
          {data ? t(`artwork.current.${current}`) : ' '}
        </p>
        <Button
          intent="secondary"
          size="sm"
          disabled={!data?.current.picked || picking.isLoading}
          onClick={() => { void pick({ automatic: true }) }}
          data-testid="artwork-picker-automatic"
        >
          {t('artwork.automatic')}
        </Button>
      </div>

      {options()}

      {shownCredits.map((credit) => (
        <p key={credit.id} data-testid="artwork-picker-credit" data-provider={credit.id} className="m-0 type-body-s text-text-soft">
          {credit.attribution}
          {credit.contributeUrl && (
            <>
              {' '}
              <a href={credit.contributeUrl} target="_blank" rel="noreferrer" className="text-text-body underline decoration-rule underline-offset-2 hover:text-text hover:decoration-current">
                {t('artwork.contribute', { name: credit.name })}
              </a>
            </>
          )}
        </p>
      ))}
    </div>
  )
}

export type ArtworkPickerProps = {
  owner: ArtworkOwnerRef,
  // What the artwork is for, under the picker's title: the movie, the show, or the season.
  title: string,
  open: boolean,
  onClose: () => void,
  anchor?: Anchor,
}

/*
  Browses the online artwork for one movie, show or season and picks one per kind. A pick is kept
  through re-indexing; "Use automatic" hands the kind back to the server's artwork jobs, which
  prefer files on disk. A pick refreshes the title's details, so the page shows the new art.
*/
export const ArtworkPicker = ({ owner, title, open, onClose, anchor }: ArtworkPickerProps) => {
  const t = useStrings(strings)
  const kinds = KINDS_BY_OWNER[owner.ownerType]
  const [kind, setKind] = useState<PickableArtworkKind>(kinds[0])

  return (
    <Popout
      open={open}
      onClose={onClose}
      anchor={anchor}
      title={t('artwork.title')}
      subtitle={title}
      data-testid="artwork-picker"
      data-owner={`${owner.ownerType}:${owner.id}`}
    >
      <div className="flex flex-col gap-s">
        {kinds.length > 1 && (
          <Tabs value={kind} onValueChange={(value) => setKind(value as PickableArtworkKind)} className="min-w-0">
            <div className="-m-2xs min-w-0 overflow-x-auto p-2xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <TabsList aria-label={t('artwork.kinds')} className="gap-0 bg-glass-strong p-[calc(var(--cb-space-2xs)/2)] [&>[data-slot=tabs-indicator]]:bg-text/14">
                {kinds.map((each) => (
                  <TabsTrigger key={each} value={each} data-testid="artwork-picker-kind" data-kind={each} className="py-2xs font-text type-body-s leading-[1.25] font-semibold text-text-body hover:text-text data-active:text-text">
                    {t(`artwork.kind.${each}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>
        )}
        <Choices key={kind} owner={owner} kind={kind} />
      </div>
    </Popout>
  )
}

type Opened = { owner: ArtworkOwnerRef, title: string, anchor: Element | null }

/*
  A page's artwork picker: `open(owner, title, anchor)` shows it by the control pressed, and
  `picker` is the element to render. Pressing the same control again closes it.
*/
export const useArtworkPicker = () => {
  const [opened, setOpened] = useState<Opened | null>(null)
  const [open, setOpen] = useState(false)

  const show = useCallback((owner: ArtworkOwnerRef, title: string, anchor: Anchor) => {
    const element = anchorOf(anchor)
    if (open && element && opened?.anchor === element) {
      setOpen(false)
      return
    }
    setOpened({ owner, title, anchor: element })
    setOpen(true)
  }, [open, opened])

  const picker = opened && (
    <ArtworkPicker
      key={`${opened.owner.ownerType}:${opened.owner.id}`}
      owner={opened.owner}
      title={opened.title}
      open={open}
      onClose={() => setOpen(false)}
      anchor={opened.anchor}
    />
  )

  return { open: show, picker }
}
