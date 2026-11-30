import { describe, expect, it } from 'vitest'
import { numToInput, parseNum } from './parse'

describe('saisie numérique', () => {
  it('accepte espaces, virgule, symboles', () => {
    expect(parseNum('1 245 275,5')).toBe(1245275.5)
    expect(parseNum('7,4 %')).toBe(7.4)
    expect(parseNum('850000 €')).toBe(850000)
    expect(parseNum('')).toBeNull()
    expect(parseNum('abc')).toBeNull()
  })
  it('réaffiche avec virgule', () => {
    expect(numToInput(11.5)).toBe('11,5')
    expect(numToInput(null)).toBe('')
  })
})
