import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('fs', () => ({ writeFileSync: vi.fn(), default: { writeFileSync: vi.fn() } }))

vi.mock('stream', () => ({ Readable: { from: vi.fn((arr: unknown[]) => arr) }, default: { Readable: { from: vi.fn((arr: unknown[]) => arr) } } }))

vi.mock('../lib/config', () => ({
  config: {
    database: {
      googleJsonFile: {
        googleDriveFileId: 'file123',
        serviceAccount: {},
      },
    },
  },
}))

const filesGetMock = vi.fn()
const filesUpdateMock = vi.fn()

vi.mock('googleapis', () => ({
  google: {
    auth: { GoogleAuth: vi.fn() },
    drive: () => ({ files: { get: filesGetMock, update: filesUpdateMock } }),
  },
}))

import { driveJsonStore } from '../lib/store/driveJsonStore'
import { toApiEntry } from '../lib/storedData'
import { encodeYearBitmap } from '../lib/practiceLog'
import type { Phrase } from '../types'

// Legacy on-disk shape was just the phrases array; the current shape is
// { phrases, preparedQuizFileIds, readArticleIds }. mockStoredPhrases keeps testing the
// legacy array shape (backward compat), writtenPhrases reads the current one.
function mockStoredPhrases(docs: Partial<Phrase>[]) {
  filesGetMock.mockResolvedValue({ data: JSON.stringify(docs) })
}

function mockStoredRoot(docs: Partial<Phrase>[], preparedQuizFileIds: string[] = [], readArticleIds: string[] = []) {
  filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: docs, preparedQuizFileIds, readArticleIds }) })
}

function writtenPhrases(): Phrase[] {
  const body = filesUpdateMock.mock.calls[0][0].media.body[0] as string
  return JSON.parse(body).phrases
}

function writtenRoot(): { preparedQuizFileIds: string[]; readArticleIds: string[]; listeningLinks: unknown[]; hardToHearPhrases: Record<string, unknown[]> } {
  const body = filesUpdateMock.mock.calls[0][0].media.body[0] as string
  return JSON.parse(body)
}

const base = { normalizedWord: '', meanings: [{ translation: '', examples: [] }], createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z' }

describe('phrases.getAllAsync — meanings migration', () => {
  beforeEach(() => {
    filesGetMock.mockReset()
  })

  it('wraps a legacy single translation/examples pair into a one-item meanings array', async () => {
    // Legacy on-disk shape predates `meanings` — cast past the current type.
    mockStoredPhrases([{
      id: '1', word: 'gezellig', normalizedWord: 'gezellig',
      translation: 'cozy', examples: ['Wat een gezellige avond.'],
      createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z',
    } as unknown as Partial<Phrase>])

    const [doc] = await driveJsonStore.phrases.getAllAsync()

    expect(doc.meanings).toEqual([{ translation: 'cozy', examples: ['Wat een gezellige avond.'] }])
  })

  it('leaves a doc already shaped with meanings unchanged', async () => {
    const meanings = [
      { translation: 'to assign', examples: ['Ik ken taken toe.'] },
      { translation: 'to award', examples: [] },
    ]
    mockStoredPhrases([{
      id: '1', word: 'toekennen', normalizedWord: 'toekennen', meanings,
      createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z',
    }])

    const [doc] = await driveJsonStore.phrases.getAllAsync()

    expect(doc.meanings).toEqual(meanings)
  })

  it('defaults to one empty meaning when there is no legacy translation either', async () => {
    mockStoredPhrases([{
      id: '1', word: 'x', normalizedWord: 'x',
      createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z',
    }])

    const [doc] = await driveJsonStore.phrases.getAllAsync()

    expect(doc.meanings).toEqual([{ translation: '', examples: [] }])
  })
})

describe('picture field', () => {
  beforeEach(() => {
    filesGetMock.mockReset()
  })

  it('keeps a stored picture id and passes it to the API entry', async () => {
    mockStoredPhrases([{ ...base, id: '1', word: 'fiets', picture: 'pic1' }])

    const [doc] = await driveJsonStore.phrases.getAllAsync()

    expect(doc.picture).toBe('pic1')
    expect(toApiEntry(doc).picture).toBe('pic1')
  })

  it('leaves picture out when it is missing or not a string', async () => {
    mockStoredPhrases([
      { ...base, id: '1', word: 'a' },
      { ...base, id: '2', word: 'b', picture: 42 } as unknown as Partial<Phrase>,
    ])

    const docs = await driveJsonStore.phrases.getAllAsync()

    expect(docs.map(d => 'picture' in d)).toEqual([false, false])
    expect('picture' in toApiEntry(docs[0])).toBe(false)
  })
})

describe('root document shape (phrases + marked file ids)', () => {
  beforeEach(() => {
    filesGetMock.mockReset()
    filesUpdateMock.mockReset()
    filesUpdateMock.mockResolvedValue({})
  })

  it('reads phrases from a legacy array-shaped root, defaulting preparedQuizFileIds to empty', async () => {
    mockStoredPhrases([{ ...base, id: '1', word: 'a' }])

    const words = await driveJsonStore.phrases.getAllAsync()
    const prepared = await driveJsonStore.markedFiles.getIdsAsync('quiz')

    expect(words).toHaveLength(1)
    expect(prepared).toEqual([])
  })

  it('reads phrases and preparedQuizFileIds from the current object-shaped root', async () => {
    mockStoredRoot([{ ...base, id: '1', word: 'a' }], ['fileA', 'fileB'])

    const words = await driveJsonStore.phrases.getAllAsync()
    const prepared = await driveJsonStore.markedFiles.getIdsAsync('quiz')

    expect(words).toHaveLength(1)
    expect(prepared).toEqual(['fileA', 'fileB'])
  })

  it('markedFiles.setMarkedAsync for articles writes readArticleIds and leaves quiz ids alone', async () => {
    mockStoredRoot([], ['fileA'], ['art1'])

    const result = await driveJsonStore.markedFiles.setMarkedAsync('articles', 'art2', true)

    expect(result).toEqual(['art1', 'art2'])
    expect(writtenRoot()).toMatchObject({ preparedQuizFileIds: ['fileA'], readArticleIds: ['art1', 'art2'] })
  })

  it('markedFiles.getIdsAsync reads readArticleIds, defaulting to empty on a root without them', async () => {
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [], preparedQuizFileIds: ['fileA'] }) })

    expect(await driveJsonStore.markedFiles.getIdsAsync('articles')).toEqual([])
  })

  it('a phrase write (renameTagAsync) preserves the marked file ids', async () => {
    mockStoredRoot([{ ...base, id: '1', word: 'a', tags: ['werk'] }], ['fileA'], ['art1'])

    await driveJsonStore.phrases.renameTagAsync('werk', 'kantoor')

    expect(writtenRoot()).toMatchObject({ preparedQuizFileIds: ['fileA'], readArticleIds: ['art1'] })
    expect(writtenPhrases()[0].tags).toEqual(['kantoor'])
  })
})

describe('listening links', () => {
  const link = { id: 'l1', title: 'Journaal', url: 'https://youtu.be/a', createdAt: '2024-01-01T00:00:00.000Z' }

  beforeEach(() => {
    filesGetMock.mockReset()
    filesUpdateMock.mockReset()
    filesUpdateMock.mockResolvedValue({})
  })

  it('defaults to an empty list on a root without listeningLinks', async () => {
    mockStoredRoot([])

    expect(await driveJsonStore.listeningLinks.getAllAsync()).toEqual([])
  })

  it('drops malformed entries when reading', async () => {
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [], listeningLinks: [link, { id: 'x' }, null] }) })

    expect(await driveJsonStore.listeningLinks.getAllAsync()).toEqual([link])
  })

  it('listeningLinks.updateAsync does not write when the id is unknown', async () => {
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [], listeningLinks: [link] }) })

    expect(await driveJsonStore.listeningLinks.updateAsync('nope', { positionSeconds: 10 })).toEqual([link])
    expect(filesUpdateMock).not.toHaveBeenCalled()
  })

  it('drops malformed phrases when reading', async () => {
    const phrase = { id: 'p1', text: 'gezellig', imported: true, seconds: 1043 }
    const badSeconds = { id: 'p2', text: 'hoi', imported: false, seconds: -1 }
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [], listeningLinks: [{ ...link, phrases: [phrase, { id: 'x' }, badSeconds] }] }) })

    expect(await driveJsonStore.listeningLinks.getAllAsync()).toEqual([{ ...link, phrases: [phrase] }])
  })

  it('listeningLinks.deleteAsync does not write when the id is unknown', async () => {
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [], listeningLinks: [link] }) })

    expect(await driveJsonStore.listeningLinks.deleteAsync('nope')).toEqual([link])
    expect(filesUpdateMock).not.toHaveBeenCalled()
  })

  it('a phrase write preserves the listening links', async () => {
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [{ ...base, id: '1', word: 'a', tags: ['werk'] }], listeningLinks: [link] }) })

    await driveJsonStore.phrases.renameTagAsync('werk', 'kantoor')

    expect(writtenRoot().listeningLinks).toEqual([link])
  })
})

describe('hard-to-hear phrases', () => {
  const phrase = { id: 'h1', text: 'Dat zie je wel vaker.', seconds: 12.5, endSeconds: 14, createdAt: '2024-01-01T00:00:00.000Z' }

  beforeEach(() => {
    filesGetMock.mockReset()
    filesUpdateMock.mockReset()
    filesUpdateMock.mockResolvedValue({})
  })

  it('drops malformed entries when reading', async () => {
    const badSeconds = { ...phrase, id: 'h2', seconds: -1 }
    const badEnd = { ...phrase, id: 'h3', endSeconds: 'x' }
    const { endSeconds: _, ...withoutEnd } = { ...phrase, id: 'h4' }
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [], hardToHearPhrases: { a: [phrase, badSeconds, badEnd, withoutEnd, { id: 'x' }], b: 'nope' } }) })

    expect(await driveJsonStore.hardToHear.getForVideoAsync('a')).toEqual([phrase, withoutEnd])
    expect(await driveJsonStore.hardToHear.getForVideoAsync('b')).toEqual([])
  })

  it('hardToHear.addAsync does not write the same line twice', async () => {
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [], hardToHearPhrases: { hetjournaal: [phrase] } }) })

    expect(await driveJsonStore.hardToHear.addAsync('Het Journaal', phrase.text, phrase.seconds, phrase.endSeconds)).toEqual([phrase])
    expect(filesUpdateMock).not.toHaveBeenCalled()
  })

  it('hardToHear.deleteAsync does not write when the id is unknown', async () => {
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [], hardToHearPhrases: { hetjournaal: [phrase] } }) })

    expect(await driveJsonStore.hardToHear.deleteAsync('Het Journaal', 'nope')).toEqual([phrase])
    expect(filesUpdateMock).not.toHaveBeenCalled()
  })

  it('a phrase write preserves the hard-to-hear lines', async () => {
    filesGetMock.mockResolvedValue({ data: JSON.stringify({ phrases: [{ ...base, id: '1', word: 'a', tags: ['werk'] }], hardToHearPhrases: { hetjournaal: [phrase] } }) })

    await driveJsonStore.phrases.renameTagAsync('werk', 'kantoor')

    expect(writtenRoot().hardToHearPhrases).toEqual({ hetjournaal: [phrase] })
  })
})

describe('renameTagAsync', () => {
  beforeEach(() => {
    filesGetMock.mockReset()
    filesUpdateMock.mockReset()
    filesUpdateMock.mockResolvedValue({})
  })

  it('does not write when no phrase has the tag', async () => {
    mockStoredPhrases([{ ...base, id: '1', word: 'a', tags: ['reizen'] }])

    const count = await driveJsonStore.phrases.renameTagAsync('werk', 'kantoor')

    expect(count).toBe(0)
    expect(filesUpdateMock).not.toHaveBeenCalled()
  })
})

describe('practice log as a per-year bitmap in appProperties', () => {
  beforeEach(() => {
    filesGetMock.mockReset()
    filesUpdateMock.mockReset()
    filesUpdateMock.mockResolvedValue({})
  })

  it('returns an empty list when there is no practice log yet', async () => {
    filesGetMock.mockResolvedValue({ data: { appProperties: undefined } })

    expect(await driveJsonStore.practiceLog.getDatesAsync('oefensessie')).toEqual([])
  })

  it('decodes dates from the per-year bitmap appProperties, sorted', async () => {
    filesGetMock.mockResolvedValue({
      data: {
        appProperties: {
          practice_oefensessie_2026: encodeYearBitmap([0, 261]), // 2026-01-01, 2026-09-19
          unrelated_key: 'ignored',
        },
      },
    })

    expect(await driveJsonStore.practiceLog.getDatesAsync('oefensessie')).toEqual(['2026-01-01', '2026-09-19'])
  })

  it('adds a new date to the year bitmap and writes only that property', async () => {
    filesGetMock
      .mockResolvedValueOnce({ data: { appProperties: {} } }) // read before write
      .mockResolvedValueOnce({ data: { appProperties: { practice_quiz_2026: encodeYearBitmap([261]) } } }) // read after write, for the return value

    const dates = await driveJsonStore.practiceLog.markDateAsync('quiz', '2026-09-19')

    expect(filesUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        fileId: 'file123',
        requestBody: { appProperties: { practice_quiz_2026: encodeYearBitmap([261]) } },
      })
    )
    expect(dates).toEqual(['2026-09-19'])
  })

  it('does not write again when the date is already marked', async () => {
    filesGetMock.mockResolvedValue({ data: { appProperties: { practice_quiz_2026: encodeYearBitmap([261]) } } })

    const dates = await driveJsonStore.practiceLog.markDateAsync('quiz', '2026-09-19')

    expect(filesUpdateMock).not.toHaveBeenCalled()
    expect(dates).toEqual(['2026-09-19'])
  })
})

describe('unmarking a practice day in the bitmap', () => {
  beforeEach(() => {
    filesGetMock.mockReset()
    filesUpdateMock.mockReset()
    filesUpdateMock.mockResolvedValue({})
  })

  it('clears a day from the year bitmap, leaving other days intact', async () => {
    filesGetMock
      .mockResolvedValueOnce({ data: { appProperties: { practice_quiz_2026: encodeYearBitmap([0, 261]) } } }) // read before write
      .mockResolvedValueOnce({ data: { appProperties: { practice_quiz_2026: encodeYearBitmap([0]) } } }) // read after write

    const dates = await driveJsonStore.practiceLog.unmarkDateAsync('quiz', '2026-09-19')

    expect(filesUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        fileId: 'file123',
        requestBody: { appProperties: { practice_quiz_2026: encodeYearBitmap([0]) } },
      })
    )
    expect(dates).toEqual(['2026-01-01'])
  })

  it('does not write when the date is not marked', async () => {
    filesGetMock.mockResolvedValue({ data: { appProperties: { practice_quiz_2026: encodeYearBitmap([0]) } } })

    await driveJsonStore.practiceLog.unmarkDateAsync('quiz', '2026-09-19')

    expect(filesUpdateMock).not.toHaveBeenCalled()
  })

  it('does not write when there is no log for that year at all', async () => {
    filesGetMock.mockResolvedValue({ data: { appProperties: {} } })

    const dates = await driveJsonStore.practiceLog.unmarkDateAsync('quiz', '2026-09-19')

    expect(filesUpdateMock).not.toHaveBeenCalled()
    expect(dates).toEqual([])
  })
})
