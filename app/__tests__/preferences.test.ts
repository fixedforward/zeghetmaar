import { describe, it, expect } from 'vitest'
import { fromStoredPracticeSize, parsePreferences, toStoredPracticeSize } from '../lib/preferences'

const video = { folderId: 'f1', fileId: 'v1', name: 'Les 3.mp4' }

describe('parsePreferences', () => {
  it('keeps a good value of every key', () => {
    const body = {
      theme: 'donker',
      tabOrder: ['links', 'taaleilanden'],
      hiddenTabs: ['vertaler'],
      videoSize: 'klein',
      islandPracticeSize: 20,
      picturePracticeSize: 3,
      lastVideo: video,
    }

    expect(parsePreferences(body)).toEqual(body)
  })

  it('drops unknown keys', () => {
    expect(parsePreferences({ theme: 'licht', bogus: 1, isAdmin: true })).toEqual({ theme: 'licht' })
  })

  it('drops a theme that is not a choice', () => {
    expect(parsePreferences({ theme: 'paars' })).toEqual({})
    expect(parsePreferences({ theme: 5 })).toEqual({})
  })

  it('drops unknown and double tabs from the tab lists and the lists that are not lists', () => {
    expect(parsePreferences({ tabOrder: ['links', 'bestaatniet', 'vandaag', 'links', 'taaleilanden'] })).toEqual({ tabOrder: ['links', 'taaleilanden'] })
    expect(parsePreferences({ hiddenTabs: ['vertaler', 'bestaatniet'] })).toEqual({ hiddenTabs: ['vertaler'] })
    expect(parsePreferences({ tabOrder: 'links', hiddenTabs: { 0: 'links' } })).toEqual({})
  })

  it('drops a video size that is not one of the sizes', () => {
    expect(parsePreferences({ videoSize: 'gigantisch' })).toEqual({})
    expect(parsePreferences({ videoSize: 'toString' })).toEqual({})
  })

  it('drops a practice size that is not an option', () => {
    expect(parsePreferences({ islandPracticeSize: 7, picturePracticeSize: 7 })).toEqual({})
    expect(parsePreferences({ islandPracticeSize: '20', picturePracticeSize: '3' })).toEqual({})
    expect(parsePreferences({ islandPracticeSize: 10, picturePracticeSize: 10 })).toEqual({ islandPracticeSize: 10, picturePracticeSize: 10 })
  })

  it('keeps 0 as the stored "alle" and drops null', () => {
    expect(parsePreferences({ islandPracticeSize: 0, picturePracticeSize: 0 })).toEqual({ islandPracticeSize: 0, picturePracticeSize: 0 })
    expect(parsePreferences({ islandPracticeSize: null, picturePracticeSize: null })).toEqual({})
  })

  it('drops a last video that is broken or incomplete and keeps only its three fields', () => {
    expect(parsePreferences({ lastVideo: { folderId: 'f1' } })).toEqual({})
    expect(parsePreferences({ lastVideo: 'Les 3.mp4' })).toEqual({})
    expect(parsePreferences({ lastVideo: null })).toEqual({})
    expect(parsePreferences({ lastVideo: { ...video, extra: 1 } })).toEqual({ lastVideo: video })
  })

  it('keeps the good keys when others are bad', () => {
    expect(parsePreferences({ theme: 'paars', videoSize: 'middel' })).toEqual({ videoSize: 'middel' })
  })

  it('gives an empty object for a body that is not an object', () => {
    expect(parsePreferences(null)).toEqual({})
    expect(parsePreferences('theme')).toEqual({})
    expect(parsePreferences(['donker'])).toEqual({})
    expect(parsePreferences(undefined)).toEqual({})
  })
})

describe('stored practice size', () => {
  it('stores alle (Infinity) as 0 and leaves other sizes as they are', () => {
    expect(toStoredPracticeSize(Infinity)).toBe(0)
    expect(toStoredPracticeSize(10)).toBe(10)
  })

  it('reads 0 as alle (Infinity) and leaves other sizes as they are', () => {
    expect(fromStoredPracticeSize(0)).toBe(Infinity)
    expect(fromStoredPracticeSize(10)).toBe(10)
  })

  it('round-trips', () => {
    for (const size of [1, 5, 10, 30, Infinity]) expect(fromStoredPracticeSize(toStoredPracticeSize(size))).toBe(size)
  })
})
