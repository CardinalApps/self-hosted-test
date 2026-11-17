export const pluralize = (num, singular, plural) => {
  if (num === 1) {
    return singular
  } else {
    return plural
  }
}

/**
 * Escapes text for interpolation into markup, for the few places that render trusted HTML around
 * values that did not come from this app.
 */
export const escapeHtml = (text: unknown): string => {
  if (text === undefined || text === null) {
    return ''
  }

  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
