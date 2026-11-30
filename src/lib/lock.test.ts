import { describe, expect, it } from 'vitest'
import { checkCode, isValidCode, makeLock } from './lock'

describe('code de verrouillage', () => {
  it('4 chiffres exactement', () => {
    expect(isValidCode('1234')).toBe(true)
    expect(isValidCode('123')).toBe(false)
    expect(isValidCode('12a4')).toBe(false)
  })
  it('vérifie le bon code, refuse le mauvais, ne stocke pas le code', async () => {
    const lock = await makeLock('2580')
    expect(lock.hash).not.toContain('2580')
    expect(await checkCode('2580', lock)).toBe(true)
    expect(await checkCode('0000', lock)).toBe(false)
    const other = await makeLock('2580')
    expect(other.hash).not.toBe(lock.hash) // sel différent
  })
})
