// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { isValidPictureName, parsePictureDescription, readUploadedPictureAsync, toPictureName } from '../lib/pictureUpload'

describe('parsePictureDescription', () => {
  it('takes the name from the naam: line and keeps the rest as the meaning', () => {
    const draft = parsePictureDescription('naam: Zonnebloem!\nde zonnebloem – the sunflower\ngeel – yellow\nDe zonnebloem is geel.\n')

    expect(draft).toEqual({ name: 'zonnebloem', text: 'de zonnebloem – the sunflower\ngeel – yellow\nDe zonnebloem is geel.' })
  })

  it('keeps the whole answer as the meaning when there is no naam: line', () => {
    expect(parsePictureDescription('de pan – the pan')).toEqual({ name: '', text: 'de pan – the pan' })
  })
})

describe('picture names', () => {
  it('makes a safe lower-case name', () => {
    expect(toPictureName('  De  Brug / Over?  ')).toBe('de brug over')
  })

  it('accepts letters, digits, spaces, - and _, and refuses paths and empty names', () => {
    expect(isValidPictureName('ijsje 2')).toBe(true)
    expect(isValidPictureName('crème_brûlée-1')).toBe(true)
    expect(isValidPictureName('')).toBe(false)
    expect(isValidPictureName('../geheim')).toBe(false)
    expect(isValidPictureName(' spatie')).toBe(false)
  })
})

describe('readUploadedPictureAsync', () => {
  const formWith = (file?: Blob) => {
    const form = new FormData()
    if (file) form.append('file', file, 'x')
    return form
  }

  it('reads a jpg', async () => {
    const result = await readUploadedPictureAsync(formWith(new Blob(['jpg'], { type: 'image/jpeg' })))

    expect(result).toEqual({ data: Buffer.from('jpg'), mimeType: 'image/jpeg' })
  })

  it('refuses a missing file and a type Claude cannot read', async () => {
    expect(await readUploadedPictureAsync(formWith())).toEqual({ error: 'Kies een afbeelding.', status: 400 })
    expect(await readUploadedPictureAsync(formWith(new Blob(['x'], { type: 'image/heic' })))).toMatchObject({ status: 415 })
  })
})
