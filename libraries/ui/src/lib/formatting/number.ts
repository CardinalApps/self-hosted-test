/**
 * Formats a byte count the way a file manager would.
 */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) {
    return '0 MB'
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const magnitude = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / Math.pow(1024, magnitude)

  return `${value >= 100 || magnitude === 0 ? Math.round(value) : value.toFixed(1)} ${units[magnitude]}`
}

/**
 * Formats the given number or number-like string with commas. Only the left
 * sideof the decimal will be formatted.
 */
export function formatWithCommas(input) {
  if (input === 0) {
    return '0'
  }

  if (!input) {
    return ''
  }

  let convert = input
  let rightSideOfTheDecimal

  if (typeof input === 'number') {
    convert = input.toString()
  }

  // Left side of the decimal only
  if (convert.includes('.')) {
    const parts = convert.split('.')
    convert = parts[0]
    rightSideOfTheDecimal = parts[1]
  }

  const converted = convert.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")

  if (rightSideOfTheDecimal) {
    return converted + '.' + rightSideOfTheDecimal
  } else {
    return converted
  }
}
