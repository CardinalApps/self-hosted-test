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
