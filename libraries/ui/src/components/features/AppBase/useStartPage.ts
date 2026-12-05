import { useEffect } from 'react'
import { useSelector } from 'react-redux'

import { settingsSelectors } from '../../../store/slices/settings'

/**
 * Automatically redirect to the user's custom start page, once, on entering the signed-in app.
 */
export default function useStartPage(navigate: (to: string) => void) {
  const { startPage } = useSelector(settingsSelectors.current)

  useEffect(() => {
    if (startPage && !window.location.href.includes(startPage as string)) {
      navigate(startPage as string)
    }
  }, [])
}
