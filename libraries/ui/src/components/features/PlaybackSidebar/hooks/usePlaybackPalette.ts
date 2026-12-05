import { useAppSelector } from '../../../../hooks/useAppSelector'
import { useCoverColors } from '../../../../hooks/useCoverColors'
import { getContrastTextColor } from '../../../../lib/color/getContrastTextColor'
import { settingsSelectors } from '../../../../store/slices/settings'

/*
  Whether text on a surface painted with these artwork colours should be light or dark. Only glass
  paints a surface with them, so without glass, or without colours to go on, there is no verdict
  and the theme's own text colours stand.
*/
export const playbackContrast = (colors: string[], glass: boolean): 'light' | 'dark' | undefined => (
  glass && colors.length > 0 ? getContrastTextColor(colors) : undefined
)

/**
 * The playing track's artwork colours (empty while nothing is sampled, or nothing plays) and the
 * text contrast verdict for a glass surface painted with them.
 */
export const usePlaybackPalette = (coverSrc: string | null | undefined) => {
  const { enable_glass } = useAppSelector(settingsSelectors.current)
  const colors = useCoverColors(coverSrc)

  return { colors, contrast: playbackContrast(colors, !!enable_glass) }
}
