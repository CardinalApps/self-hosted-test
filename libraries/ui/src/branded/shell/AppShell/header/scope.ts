import { CardinalApp } from '../../../../lib/env/cardinal'
import type { LibraryMediaType } from '../../../../store/apis/libraries'

const APP_MEDIA: Partial<Record<CardinalApp, LibraryMediaType[]>> = {
  [CardinalApp.CINEMA]: ['movies', 'tv'],
  [CardinalApp.MUSIC]: ['music'],
  [CardinalApp.PHOTOS]: ['photos'],
}

/*
  The libraries that are an app's own: the ones with a folder in its media directories. An app with
  no media of its own keeps them all, and so does a library whose server is too old to say what it
  holds, which is how the switcher behaved before.
*/
export const librariesFor = <T extends { mediaTypes?: string[] }>(app: CardinalApp | null, libraries: T[]): T[] => {
  const media: string[] | undefined = app ? APP_MEDIA[app] : undefined

  return media ? libraries.filter((library) => !library.mediaTypes || library.mediaTypes.some((type) => media.includes(type))) : libraries
}

/*
  The libraries a scoped list should ask for, from the ones chosen and the ones the server lists.
  `undefined` while a choice can't be checked yet, so nothing goes out with a library the server
  has since deleted. A server that couldn't list its libraries (`known` null) gets no scope at all:
  with no list there is no switcher, and a filter nobody can see or undo would hide everything.
*/
export const libraryScope = (chosen: string[], known: string[] | null | undefined): string[] | undefined => {
  if (!chosen.length || known === null) {
    return []
  }
  if (known === undefined) {
    return undefined
  }

  return chosen.filter((id) => known.includes(id))
}

// The switcher shows whenever the account sees a library, even one: it says what the app is showing.
export const switcherShown = (libraryCount: number) => libraryCount > 0
