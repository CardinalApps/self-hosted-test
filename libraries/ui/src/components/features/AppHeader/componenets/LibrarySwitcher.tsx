import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { useGetLibrariesQuery } from '../../../../store/apis/libraries'
import { layoutSelectors } from '../../../../store/slices/layout'
import { libraryActions, librarySelectors } from '../../../../store/slices/library'
import { settingsSelectors } from '../../../../store/slices/settings'
import Select from '../../../forms/Select'

import i18n from '../i18n'

type LibrarySwitcherProps = {
  /* Passing a handler takes the switcher off the app-wide library context and onto the caller's
     own selection, for surfaces that pick libraries for something other than what is on screen. */
  value?: string[],
  onChange?: (libraryIds: string[]) => void,
  // The header's switcher answers to the layout flag; one a page places itself has already decided
  alwaysShow?: boolean,
  selectPlaceholder?: string,
  size?: 'l' | 'm' | 's',
}

const LibrarySwitcher = ({
  value,
  onChange,
  alwaysShow = false,
  selectPlaceholder,
  size = 's',
}: LibrarySwitcherProps = {}) => {
  const dispatch = useAppDispatch()
  const { lang } = useAppSelector(settingsSelectors.current)
  const currentLibrary = useAppSelector(librarySelectors.current)
  const showLibrarySwitcher = useAppSelector(layoutSelectors.showLibrarySwitcher)
  const controlled = !!onChange

  const {
    data: allLibrariesResponse,
  } = useGetLibrariesQuery({ take: 9999, skip: 0, order: 'ASC' })
  const allLibraries = allLibrariesResponse

  const libraryOptions = (): Record<string, string>[] => {
    if (Array.isArray(allLibraries)) {
      return allLibraries.map((lib) => {
        return {
          label: lib.name,
          value: lib.libraryId,
        }
      })
    }
  }

  const handleSwitchLibrary = (val) => {
    if (controlled) {
      onChange(val ?? [])
    } else {
      dispatch(libraryActions.set(val))
    }
  }

  return showLibrarySwitcher || alwaysShow
    ? (
        <div className="library-switcher">
          <Select
            name="library-context"
            selectPlaceholder={selectPlaceholder ?? i18n['libraries.placeholder'][lang]}
            noOptionsText={i18n['libraries.none'][lang]}
            options={libraryOptions()}
            value={controlled ? value : currentLibrary}
            multi={true}
            size={size}
            onChange={(val) => handleSwitchLibrary(val)}
          />
        </div>
      )
    : null
}

export default LibrarySwitcher
