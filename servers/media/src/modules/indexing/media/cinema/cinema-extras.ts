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
 * Plex's folders of one kind of extra, which name the type of everything in them.
 */
const EXTRA_TYPES_BY_FOLDER: Record<string, CinemaExtraType> = {
  'behind the scenes': CinemaExtraType.BEHIND_THE_SCENES,
  'deleted scenes': CinemaExtraType.DELETED_SCENE,
  'featurettes': CinemaExtraType.FEATURETTE,
  'interviews': CinemaExtraType.INTERVIEW,
  'scenes': CinemaExtraType.SCENE,
  'shorts': CinemaExtraType.SHORT,
  'trailers': CinemaExtraType.TRAILER,
  'other': CinemaExtraType.OTHER,
}

/**
 * The type of an extra is the first ` - ` segment when it is one of the
 * documented names. Anything else takes the type of the folder it is in, or
 * OTHER, with the whole stem as the title.
 */
export function parseExtraName(stem: string, folderType?: CinemaExtraType | null): { extraType: CinemaExtraType, extraTitle: string } {
  const trimmed = (stem ?? '').trim()
  const segments = trimmed.split(' - ').map((segment) => segment.trim())
  const known = EXTRA_TYPES_BY_NAME[segments[0]?.toLowerCase()]

  if (!known) {
    return { extraType: folderType ?? CinemaExtraType.OTHER, extraTitle: trimmed }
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

/**
 * The type a Plex extras folder name stands for, `Trailers` or `Shorts` in any
 * case, or null for every other folder, `Extras` included.
 */
export function extrasFolderType(folderName: string): CinemaExtraType | null {
  return EXTRA_TYPES_BY_FOLDER[(folderName ?? '').trim().toLowerCase()] ?? null
}
