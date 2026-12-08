import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'

import { containsPattern, foldCase, SEARCH_MAX_LENGTH } from './search'
import { SearchQuery } from '../decorators/SearchQuery.decorator'

class SearchableDto {
  @SearchQuery('Test search.')
  search?: string
}

const parse = (query: Record<string, unknown>) => {
  const dto = plainToInstance(SearchableDto, query)
  return { dto, errors: validateSync(dto, { whitelist: true }) }
}

describe('Utils: search', () => {
  describe('containsPattern()', () => {
    it('wraps the term for a substring match', () => {
      expect(containsPattern('abc')).toBe('%abc%')
    })

    it('lowercases the term, including non-ASCII letters', () => {
      expect(containsPattern('ÉCLAIR Über')).toBe('%éclair über%')
    })

    it('escapes LIKE wildcards and the escape character itself', () => {
      expect(containsPattern('100%')).toBe('%100!%%')
      expect(containsPattern('a_b')).toBe('%a!_b%')
      expect(containsPattern('wow!')).toBe('%wow!!%')
    })

    it('leaves backslashes literal', () => {
      expect(containsPattern('AC\\DC')).toBe('%ac\\dc%')
    })
  })

  describe('foldCase()', () => {
    it('lowercases beyond ASCII', () => {
      expect(foldCase('ÀÉÎÕÜ ΣΑΣ Ж')).toBe('àéîõü σας ж')
    })

    it('passes non-strings through, so NULL columns stay NULL', () => {
      expect(foldCase(null)).toBe(null)
    })
  })

  describe('@SearchQuery()', () => {
    it('trims the term', () => {
      const { dto, errors } = parse({ search: '  hello  ' })
      expect(errors).toEqual([])
      expect(dto.search).toBe('hello')
    })

    it.each(['', '   '])('treats %p as no filter', (value) => {
      const { dto, errors } = parse({ search: value })
      expect(errors).toEqual([])
      expect(dto.search).toBeUndefined()
    })

    it('caps the length after trimming', () => {
      expect(parse({ search: ` ${'a'.repeat(SEARCH_MAX_LENGTH)} ` }).errors).toEqual([])
      expect(parse({ search: 'a'.repeat(SEARCH_MAX_LENGTH + 1) }).errors.map((error) => error.property)).toEqual(['search'])
    })

    it('rejects a repeated parameter', () => {
      expect(parse({ search: ['a', 'b'] }).errors.map((error) => error.property)).toEqual(['search'])
    })
  })
})
