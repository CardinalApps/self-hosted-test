import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@cardinalapps/branding/popover'

import { useStrings } from '../../../../hooks/useStrings'
import { useGetInstanceQuery } from '../../../../store/apis/instance'

import { focusRing } from '../../Layout'
import strings from './i18n'

/*
  "Kiosk" in the header while the server is a demo, as the legacy header's badge was, and what that
  means for this app when it's opened. `body` is the app's own account of it.
*/
export const KioskNote = ({ body }: { body: string }) => {
  const t = useStrings(strings)
  const { data: instance } = useGetInstanceQuery()

  if (!instance?.kioskMode) {
    return null
  }

  return (
    <Popover>
      <PopoverTrigger
        data-testid="header-kiosk"
        className={`flex h-[2.75rem] shrink-0 cursor-pointer items-center border-0 bg-transparent px-xs type-label text-label transition-colors duration-fast ease-standard hover:bg-surface-hover data-popup-open:bg-surface-hover motion-reduce:transition-none ${focusRing}`}
      >
        {t('header.kiosk')}
      </PopoverTrigger>
      <PopoverContent align="end" data-testid="header-kiosk-popover">
        <PopoverTitle className="m-0 type-body font-semibold text-text">{t('header.kiosk.title')}</PopoverTitle>
        <PopoverDescription className="m-0 type-body-s text-text-body">{body}</PopoverDescription>
      </PopoverContent>
    </Popover>
  )
}
