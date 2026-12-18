import { describe, it, expect } from 'vitest'
import { scaledSize } from '../lib/imageResize'

describe('scaledSize', () => {
  it('shrinks the longest side to 1600 px and keeps the shape', () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(scaledSize(3000, 4000)).toEqual({ width: 1200, height: 1600 })
  })

  it('leaves a small picture as it is', () => {
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 })
  })
})
