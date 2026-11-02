import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('quotes every cell and separates rows with CRLF', () => {
    expect(toCsv(['Name', 'Score'], [['Asha', 90], ['Ravi', 75]])).toBe('"Name","Score"\r\n"Asha","90"\r\n"Ravi","75"')
  })

  it('escapes double quotes and keeps commas inside a cell', () => {
    expect(toCsv(['Note'], [['He said "hi", twice']])).toBe('"Note"\r\n"He said ""hi"", twice"')
  })

  it('defuses spreadsheet formulas in cells that start with = + - @', () => {
    for (const bad of ['=SUM(A1)', '+1', '-2', '@cmd']) {
      expect(toCsv(['x'], [[bad]])).toBe(`"x"\r\n"'${bad}"`)
    }
  })

  it('leaves ordinary cells alone', () => {
    expect(toCsv(['x'], [['a-b']])).toBe('"x"\r\n"a-b"')
  })
})
