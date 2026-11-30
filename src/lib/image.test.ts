import { describe, expect, it } from 'vitest'
import { fitWithin, isHeic } from './image'

describe('photos', () => {
  it('réduit au plus grand côté 1 600 px', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
  it('reconnaît le HEIC', () => {
    expect(isHeic(new File([''], 'IMG_0001.HEIC'))).toBe(true)
    expect(isHeic(new Blob([''], { type: 'image/heif' }))).toBe(true)
    expect(isHeic(new File([''], 'photo.jpg', { type: 'image/jpeg' }))).toBe(false)
  })
})
