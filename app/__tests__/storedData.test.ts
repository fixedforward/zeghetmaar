import { describe, it, expect } from 'vitest'
import { listeningVideoKey, normalizeMeanings } from '../lib/storedData'

describe('normalizeMeanings', () => {
  it('rejects a non-array or empty array', () => {
    expect(normalizeMeanings(undefined)).toBeNull()
    expect(normalizeMeanings('not an array')).toBeNull()
    expect(normalizeMeanings([])).toBeNull()
  })

  it('rejects a meaning with a blank translation', () => {
    expect(normalizeMeanings([{ translation: '  ', examples: [] }])).toBeNull()
    expect(normalizeMeanings([{ examples: [] }])).toBeNull()
  })

  it('trims translations and dedupes/trims/drops-blank examples', () => {
    const result = normalizeMeanings([
      { translation: '  cozy  ', examples: [' a ', 'a', '', '  '] },
    ])
    expect(result).toEqual([{ translation: 'cozy', examples: ['a'] }])
  })

  it('accepts multiple meanings', () => {
    const result = normalizeMeanings([
      { translation: 'to assign', examples: [] },
      { translation: 'to award', examples: ['We awarded the prize.'] },
    ])
    expect(result).toEqual([
      { translation: 'to assign', examples: [] },
      { translation: 'to award', examples: ['We awarded the prize.'] },
    ])
  })
})

describe('listeningVideoKey', () => {
  it('drops spaces and capitals', () => {
    expect(listeningVideoKey('Het Journaal  12 Mei')).toBe('hetjournaal12mei')
  })
})
