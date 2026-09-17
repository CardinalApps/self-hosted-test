import { CinemaExtraType } from '../../../cinema/enums'

/**
 * The documented extra names, in the spelling users write them in.
 */
const EXTRA_TYPES_BY_NAME: Record<string, CinemaExtraType> = {
  'trailer': CinemaExtraType.TRAILER,
  'teaser': CinemaExtraType.TEASER,
  'deleted scene': CinemaExtraType.DELETED_SCENE,
  'behind the scenes': CinemaExtraType.BEHIND_THE_SCENES,
  'featurette': CinemaExtraType.FEATURETTE,
  'interview': CinemaExtraType.INTERVIEW,
  'scene': CinemaExtraType.SCENE,
  'short': CinemaExtraType.SHORT,
  'bloopers': CinemaExtraType.BLOOPERS,
}

/**
 * The type of an extra is the first ` - ` segment when it is one of the
 * documented names; anything else is OTHER with the whole stem as the title.
 */
export function parseExtraName(stem: string): { extraType: CinemaExtraType, extraTitle: string } {
  const trimmed = (stem ?? '').trim()
  const segments = trimmed.split(' - ').map((segment) => segment.trim())
  const known = EXTRA_TYPES_BY_NAME[segments[0]?.toLowerCase()]

  if (!known) {
    return { extraType: CinemaExtraType.OTHER, extraTitle: trimmed }
  }

  const rest = segments.slice(1).join(' - ').trim()

  return { extraType: known, extraTitle: rest || segments[0] }
}

/**
 * True when a folder name is the extras folder, which is case-insensitive.
 */
export function isExtrasFolder(folderName: string): boolean {
  return (folderName ?? '').trim().toLowerCase() === 'extras'
}
