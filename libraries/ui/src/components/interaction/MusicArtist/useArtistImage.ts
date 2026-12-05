import { useState } from 'react'

import { useAppSelector } from '../../../hooks/useAppSelector'
import { appSelectors } from '../../../store/slices/app'

// In kiosk mode an artist wears one of the demo images, picked once per tile, in place of its own.
export const useArtistImage = (image?: string | null): string | undefined => {
  const kioskMode = useAppSelector(appSelectors.kioskMode)
  const [randomKioskNumber] = useState(() => Math.floor(Math.random() * 100) + 1)

  if (kioskMode) {
    return `https://cardinalpublicstorage.blob.core.windows.net/demo-images/pregenerated/artists/${randomKioskNumber}.jpg`
  }
  return image ?? undefined
}
