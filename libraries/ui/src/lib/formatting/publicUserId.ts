/* A public user ID is twelve lowercase letters on the wire and is always shown to people in
   groups of four, which is the only form anyone is expected to read out or type back. */
const GROUP_SIZE = 4

/**
 * A public user ID in its display form, `xxxx-xxxx-xxxx`.
 *
 * Anything that is not a letter is dropped first, so an ID that already carries its hyphens comes
 * back unchanged. A value that is not twelve letters is returned as given rather than chopped into
 * groups that would misrepresent it.
 */
export const formatPublicUserId = (publicUserId?: string | null): string => {
  if (!publicUserId) {
    return ''
  }

  const letters = publicUserId.replace(/[^a-zA-Z]/g, '').toLowerCase()

  if (letters.length !== GROUP_SIZE * 3) {
    return publicUserId
  }

  return letters.match(new RegExp(`.{${GROUP_SIZE}}`, 'g')).join('-')
}
