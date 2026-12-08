/*
 * A deliberately small XML reader for NFO files. NFOs are flat documents written by media
 * managers, so all it builds is a tree of element names, attributes and text. Only the five
 * predefined entities and numeric references are decoded: a DOCTYPE is skipped, never read, so
 * no entity a file declares is ever expanded and nothing outside the file is ever fetched.
 * Anything that is not well formed is refused, and the caller ignores the file.
 */

export type XmlElement = {
  name: string,
  attributes: Record<string, string>,
  children: XmlElement[],
  text: string,
}

// Far deeper and larger than any NFO, which is a handful of levels and a few thousand elements
const MAX_DEPTH = 64
const MAX_ELEMENTS = 20000

const NAME = /^([A-Za-z_][\w.:-]*)/
const ATTRIBUTE = /([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
const ENTITY = /&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(lt|gt|amp|quot|apos));/gi
const PREDEFINED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: '\'' }

/**
 * Parses the document's root element. `rest` is whatever follows it, which a
 * Kodi NFO may use for a provider URL.
 */
export function parseXmlDocument(source: string): { root: XmlElement, rest: string } | null {
  const document: XmlElement = { name: '', attributes: {}, children: [], text: '' }
  const stack: XmlElement[] = [document]
  let index = 0
  let elements = 0

  while (index < source.length) {
    const open = source.indexOf('<', index)
    const text = source.slice(index, open === -1 ? source.length : open)

    if (text) {
      if (stack.length === 1) {
        if (text.trim()) {
          return null
        }
      } else {
        stack[stack.length - 1].text += decodeEntities(text)
      }
    }

    if (open === -1) {
      return null
    }

    if (source.startsWith('<!--', open)) {
      index = after(source, '-->', open + 4)
    } else if (source.startsWith('<![CDATA[', open)) {
      const end = source.indexOf(']]>', open + 9)
      if (end === -1 || stack.length === 1) {
        return null
      }
      stack[stack.length - 1].text += source.slice(open + 9, end)
      index = end + 3
    } else if (source.startsWith('<?', open)) {
      index = after(source, '?>', open + 2)
    } else if (source.startsWith('<!', open)) {
      index = stack.length === 1 ? skipDeclaration(source, open) : -1
    } else {
      const close = tagEnd(source, open + 1)
      if (close === -1) {
        return null
      }

      const tag = source.slice(open + 1, close)
      index = close + 1

      if (tag.startsWith('/')) {
        const current = stack.pop()
        if (stack.length === 0 || current.name !== tag.slice(1).trim()) {
          return null
        }
        if (stack.length === 1) {
          return { root: current, rest: source.slice(index) }
        }
        continue
      }

      const selfClosing = tag.endsWith('/')
      const body = selfClosing ? tag.slice(0, -1) : tag
      const name = NAME.exec(body)

      if (!name || ++elements > MAX_ELEMENTS) {
        return null
      }

      const element: XmlElement = { name: name[1], attributes: parseAttributes(body.slice(name[1].length)), children: [], text: '' }
      stack[stack.length - 1].children.push(element)

      if (selfClosing) {
        if (stack.length === 1) {
          return { root: element, rest: source.slice(index) }
        }
      } else if (stack.push(element) > MAX_DEPTH) {
        return null
      }
    }

    if (index === -1) {
      return null
    }
  }

  return null
}

/**
 * The index just past the next `marker`, or -1 when the document ends first.
 */
function after(source: string, marker: string, from: number): number {
  const end = source.indexOf(marker, from)
  return end === -1 ? -1 : end + marker.length
}

/**
 * Skips a `<!DOCTYPE …>` including any internal subset in brackets.
 */
function skipDeclaration(source: string, open: number): number {
  let depth = 0

  for (let index = open + 2; index < source.length; index++) {
    const char = source[index]
    if (char === '[') {
      depth++
    } else if (char === ']') {
      depth--
    } else if (char === '>' && depth <= 0) {
      return index + 1
    }
  }

  return -1
}

/**
 * The index of the `>` that closes a tag, ignoring any inside quoted attribute values.
 */
function tagEnd(source: string, from: number): number {
  let quote: string | null = null

  for (let index = from; index < source.length; index++) {
    const char = source[index]
    if (quote) {
      if (char === quote) {
        quote = null
      }
    } else if (char === '"' || char === '\'') {
      quote = char
    } else if (char === '<') {
      return -1
    } else if (char === '>') {
      return index
    }
  }

  return -1
}

function parseAttributes(value: string): Record<string, string> {
  const attributes: Record<string, string> = {}

  for (const match of value.matchAll(ATTRIBUTE)) {
    attributes[match[1]] = decodeEntities(match[2] ?? match[3])
  }

  return attributes
}

/**
 * Decodes the predefined entities and numeric references. Anything else,
 * `&nbsp;` or a declared entity, is left exactly as written.
 */
function decodeEntities(value: string): string {
  return value.replace(ENTITY, (match, hex: string, decimal: string, named: string) => {
    if (named) {
      return PREDEFINED[named.toLowerCase()] ?? match
    }

    const codePoint = hex ? parseInt(hex, 16) : Number(decimal)
    const valid = codePoint > 0 && codePoint <= 0x10ffff && (codePoint < 0xd800 || codePoint > 0xdfff)

    return valid ? String.fromCodePoint(codePoint) : match
  })
}
