// @vitest-environment node
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { getEmptyTestDbAsync, startMemoryMongoAsync, stopMemoryMongoAsync } from './helpers/memoryMongo'
import { createGlobalMongoStore, createMongoStore, ensureMongoIndexesAsync } from '../lib/store/mongoStore'
import { UserEmailTakenError, type AppStore, type UserStore } from '../lib/store/types'
import type { Phrase } from '../types'

const USER_A = 'user-a'
const USER_B = 'user-b'

interface EmptyStores {
  store: AppStore
  otherUserStore: UserStore
}

// Each entry gives a fresh, empty store, plus a store of another user on the same data. Every store must pass every test below.
const stores: [name: string, createEmptyStoresAsync: () => Promise<EmptyStores>][] = [
  ['mongodb', async () => {
    const db = await getEmptyTestDbAsync()
    await ensureMongoIndexesAsync(db)
    return {
      store: { ...createGlobalMongoStore(async () => db), ...createMongoStore(async () => db, USER_A) },
      otherUserStore: createMongoStore(async () => db, USER_B),
    }
  }],
]

beforeAll(startMemoryMongoAsync, 120_000)
afterAll(stopMemoryMongoAsync)

const NOW = '2026-12-16T10:00:00.000Z'

function newPhrase(word: string, extra: Partial<Omit<Phrase, 'id'>> = {}): Omit<Phrase, 'id'> {
  return {
    word,
    normalizedWord: word.toLowerCase(),
    meanings: [{ translation: 'iets', examples: [] }],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  }
}

describe.each(stores)('%s store', (_name, createEmptyStoresAsync) => {
  let store: AppStore
  let otherUserStore: UserStore

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(NOW))
    ;({ store, otherUserStore } = await createEmptyStoresAsync())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('phrases', () => {
    it('insertAsync gives the phrase an id and getAllAsync returns it', async () => {
      const inserted = await store.phrases.insertAsync(newPhrase('fiets'))

      expect(inserted.id).toBeTruthy()
      expect(inserted).toMatchObject(newPhrase('fiets'))
      expect(await store.phrases.getAllAsync()).toEqual([inserted])
    })

    it('getAllAsync lists the most recently updated phrase first', async () => {
      await store.phrases.insertAsync(newPhrase('a', { updatedAt: '2026-01-01T00:00:00.000Z' }))
      await store.phrases.insertAsync(newPhrase('b', { updatedAt: '2026-03-01T00:00:00.000Z' }))
      await store.phrases.insertAsync(newPhrase('c', { updatedAt: '2026-02-01T00:00:00.000Z' }))

      expect((await store.phrases.getAllAsync()).map(p => p.word)).toEqual(['b', 'c', 'a'])
    })

    it('findByNormalizedWordAsync finds a phrase, skipping the excluded id', async () => {
      const fiets = await store.phrases.insertAsync(newPhrase('fiets'))

      expect(await store.phrases.findByNormalizedWordAsync('fiets')).toEqual(fiets)
      expect(await store.phrases.findByNormalizedWordAsync('fiets', fiets.id)).toBeNull()
      expect(await store.phrases.findByNormalizedWordAsync('auto')).toBeNull()
    })

    it('updateAsync changes only the given fields', async () => {
      const fiets = await store.phrases.insertAsync(newPhrase('fiets', { tags: ['B2'] }))

      const updated = await store.phrases.updateAsync(fiets.id, { isFavorite: true })

      expect(updated).toEqual({ ...fiets, isFavorite: true })
      expect(await store.phrases.getAllAsync()).toEqual([updated])
    })

    it('updateAsync returns null for an unknown id', async () => {
      expect(await store.phrases.updateAsync('nope', { isFavorite: true })).toBeNull()
    })

    it('updateAsync with a field set to undefined removes that field', async () => {
      const { isFavorite: _isFavorite, ...withoutFavorite } = await store.phrases.insertAsync(newPhrase('fiets', { isFavorite: true }))

      await store.phrases.updateAsync(withoutFavorite.id, { isFavorite: undefined })

      expect((await store.phrases.getAllAsync())[0]).toEqual(withoutFavorite)
    })

    it('updateAsync with no fields returns the phrase unchanged', async () => {
      const fiets = await store.phrases.insertAsync(newPhrase('fiets'))

      expect(await store.phrases.updateAsync(fiets.id, {})).toEqual(fiets)
      expect(await store.phrases.getAllAsync()).toEqual([fiets])
    })

    it('deleteAsync removes the phrase and returns it', async () => {
      const fiets = await store.phrases.insertAsync(newPhrase('fiets'))
      const auto = await store.phrases.insertAsync(newPhrase('auto'))

      expect(await store.phrases.deleteAsync(fiets.id)).toEqual(fiets)
      expect(await store.phrases.getAllAsync()).toEqual([auto])
    })

    it('deleteAsync returns null for an unknown id and keeps the list', async () => {
      const fiets = await store.phrases.insertAsync(newPhrase('fiets'))

      expect(await store.phrases.deleteAsync('nope')).toBeNull()
      expect(await store.phrases.getAllAsync()).toEqual([fiets])
    })
  })

  describe('tags', () => {
    it('renameTagAsync renames the tag on every phrase that has it, case-insensitively', async () => {
      const a = await store.phrases.insertAsync(newPhrase('a', { tags: ['Werk', 'reizen'] }))
      const b = await store.phrases.insertAsync(newPhrase('b', { tags: ['werk'] }))
      const c = await store.phrases.insertAsync(newPhrase('c', { tags: ['reizen'] }))

      expect(await store.phrases.renameTagAsync('werk', 'kantoor')).toBe(2)

      const byId = new Map((await store.phrases.getAllAsync()).map(p => [p.id, p]))
      expect(byId.get(a.id)).toMatchObject({ tags: ['reizen', 'kantoor'], updatedAt: NOW })
      expect(byId.get(b.id)).toMatchObject({ tags: ['kantoor'], updatedAt: NOW })
      expect(byId.get(c.id)).toEqual(c)
    })

    it('renameTagAsync merges into an existing tag instead of duplicating it', async () => {
      await store.phrases.insertAsync(newPhrase('a', { tags: ['werk', 'kantoor'] }))

      await store.phrases.renameTagAsync('werk', 'kantoor')

      expect((await store.phrases.findByNormalizedWordAsync('a'))?.tags).toEqual(['kantoor'])
    })

    it('renameTagAsync returns 0 and changes nothing when no phrase has the tag', async () => {
      const a = await store.phrases.insertAsync(newPhrase('a', { tags: ['reizen'] }))

      expect(await store.phrases.renameTagAsync('werk', 'kantoor')).toBe(0)
      expect(await store.phrases.getAllAsync()).toEqual([a])
    })

    it('deleteTagAsync removes the tag from every phrase that has it', async () => {
      const a = await store.phrases.insertAsync(newPhrase('a', { tags: ['werk', 'reizen'] }))
      const b = await store.phrases.insertAsync(newPhrase('b', { tags: ['reizen'] }))

      expect(await store.phrases.deleteTagAsync('WERK')).toBe(1)

      const byId = new Map((await store.phrases.getAllAsync()).map(p => [p.id, p]))
      expect(byId.get(a.id)).toMatchObject({ tags: ['reizen'], updatedAt: NOW })
      expect(byId.get(b.id)).toEqual(b)
    })

    it('deleteTagAsync drops the tags once the last one is removed', async () => {
      await store.phrases.insertAsync(newPhrase('a', { tags: ['werk'] }))

      await store.phrases.deleteTagAsync('werk')

      expect((await store.phrases.findByNormalizedWordAsync('a'))?.tags).toBeUndefined()
    })
  })

  describe('practice log', () => {
    it('starts empty', async () => {
      expect(await store.practiceLog.getDatesAsync('taaleilanden')).toEqual([])
    })

    it('markDateAsync adds the date and returns every date of that type, sorted', async () => {
      await store.practiceLog.markDateAsync('luisteren', '2026-09-19')
      await store.practiceLog.markDateAsync('luisteren', '2025-12-31')

      expect(await store.practiceLog.markDateAsync('luisteren', '2026-01-01')).toEqual(['2025-12-31', '2026-01-01', '2026-09-19'])
    })

    it('marking the same date twice keeps it once', async () => {
      await store.practiceLog.markDateAsync('luisteren', '2026-09-19')

      expect(await store.practiceLog.markDateAsync('luisteren', '2026-09-19')).toEqual(['2026-09-19'])
    })

    it('keeps each practice type separate', async () => {
      await store.practiceLog.markDateAsync('taaleilanden', '2026-01-01')
      await store.practiceLog.markDateAsync('luisteren', '2026-09-19')

      expect(await store.practiceLog.getDatesAsync('taaleilanden')).toEqual(['2026-01-01'])
      expect(await store.practiceLog.getDatesAsync('luisteren')).toEqual(['2026-09-19'])
    })

    it('unmarkDateAsync removes only that date', async () => {
      await store.practiceLog.markDateAsync('luisteren', '2026-01-01')
      await store.practiceLog.markDateAsync('luisteren', '2026-09-19')

      expect(await store.practiceLog.unmarkDateAsync('luisteren', '2026-09-19')).toEqual(['2026-01-01'])
    })

    it('unmarkDateAsync on a date that is not marked changes nothing', async () => {
      await store.practiceLog.markDateAsync('luisteren', '2026-01-01')

      expect(await store.practiceLog.unmarkDateAsync('luisteren', '2026-09-19')).toEqual(['2026-01-01'])
    })

    it('rejects a malformed date', async () => {
      await expect(store.practiceLog.markDateAsync('luisteren', '19-09-2026')).rejects.toThrow('date must be in YYYY-MM-DD format.')
      await expect(store.practiceLog.unmarkDateAsync('luisteren', '19-09-2026')).rejects.toThrow('date must be in YYYY-MM-DD format.')
    })
  })

  describe('listening links', () => {
    it('addAsync puts the new link first', async () => {
      await store.listeningLinks.addAsync('Journaal', 'https://youtu.be/a')

      const links = await store.listeningLinks.addAsync('Podcast', 'https://youtu.be/b')

      expect(links.map(l => l.title)).toEqual(['Podcast', 'Journaal'])
      expect(links[0]).toEqual({ id: expect.any(String), title: 'Podcast', url: 'https://youtu.be/b', createdAt: NOW })
      expect(await store.listeningLinks.getAllAsync()).toEqual(links)
    })

    it('updateAsync stores the position on that link only', async () => {
      await store.listeningLinks.addAsync('Journaal', 'https://youtu.be/a')
      const [podcast, journaal] = await store.listeningLinks.addAsync('Podcast', 'https://youtu.be/b')

      const links = await store.listeningLinks.updateAsync(journaal.id, { positionSeconds: 1043 })

      expect(links).toEqual([podcast, { ...journaal, positionSeconds: 1043 }])
    })

    it('a null position clears it', async () => {
      const [link] = await store.listeningLinks.addAsync('Journaal', 'https://youtu.be/a')
      await store.listeningLinks.updateAsync(link.id, { positionSeconds: 1043 })

      const [cleared] = await store.listeningLinks.updateAsync(link.id, { positionSeconds: null })

      expect(cleared.positionSeconds).toBeUndefined()
    })

    it('updateAsync replaces the phrases and keeps the position', async () => {
      const [link] = await store.listeningLinks.addAsync('Journaal', 'https://youtu.be/a')
      await store.listeningLinks.updateAsync(link.id, { positionSeconds: 1043 })
      const phrases = [{ id: 'p1', text: 'gezellig', imported: false, seconds: 12 }]

      expect(await store.listeningLinks.updateAsync(link.id, { phrases })).toEqual([{ ...link, positionSeconds: 1043, phrases }])
    })

    it('deleteAsync removes the link', async () => {
      const [link] = await store.listeningLinks.addAsync('Journaal', 'https://youtu.be/a')

      expect(await store.listeningLinks.deleteAsync(link.id)).toEqual([])
    })

    it('an unknown id changes nothing', async () => {
      const links = await store.listeningLinks.addAsync('Journaal', 'https://youtu.be/a')

      expect(await store.listeningLinks.updateAsync('nope', { positionSeconds: 10 })).toEqual(links)
      expect(await store.listeningLinks.deleteAsync('nope')).toEqual(links)
    })
  })

  describe('language islands', () => {
    it('addAsync puts the new island first, without options', async () => {
      await store.languageIslands.addAsync('How are you?')

      const islands = await store.languageIslands.addAsync('I think so')

      expect(islands.map(i => i.english)).toEqual(['I think so', 'How are you?'])
      expect(islands[0]).toEqual({ id: expect.any(String), english: 'I think so', options: [], createdAt: NOW })
    })

    it('updateAsync changes the English phrase and the options', async () => {
      const [island] = await store.languageIslands.addAsync('How are you?')

      const islands = await store.languageIslands.updateAsync(island.id, { english: 'How are you doing?', options: ['Hoe gaat het?'] })

      expect(islands).toEqual([{ ...island, english: 'How are you doing?', options: ['Hoe gaat het?'] }])
      expect(await store.languageIslands.getAllAsync()).toEqual(islands)
    })

    it('deleteAsync removes the island, and an unknown id changes nothing', async () => {
      const [island] = await store.languageIslands.addAsync('How are you?')
      const islands = await store.languageIslands.addAsync('I think so')

      expect(await store.languageIslands.deleteAsync('nope')).toEqual(islands)
      expect((await store.languageIslands.deleteAsync(island.id)).map(i => i.english)).toEqual(['I think so'])
    })
  })

  describe('useful links', () => {
    it('addAsync keeps the links in the order they were added', async () => {
      await store.usefulLinks.addAsync('NT2 schrijven', 'https://docs.google.com/a')

      const links = await store.usefulLinks.addAsync('Woordenboek', 'https://vandale.nl')

      expect(links.map(l => l.title)).toEqual(['NT2 schrijven', 'Woordenboek'])
      expect(links[1]).toEqual({ id: expect.any(String), title: 'Woordenboek', url: 'https://vandale.nl', createdAt: NOW })
    })

    it('updateAsync changes the title and the url', async () => {
      const [link] = await store.usefulLinks.addAsync('NT2 schrijven', 'https://docs.google.com/a')

      const links = await store.usefulLinks.updateAsync(link.id, { title: 'Schrijven', url: 'https://docs.google.com/b' })

      expect(links).toEqual([{ ...link, title: 'Schrijven', url: 'https://docs.google.com/b' }])
      expect(await store.usefulLinks.getAllAsync()).toEqual(links)
    })

    it('deleteAsync removes the link, and an unknown id changes nothing', async () => {
      const [link] = await store.usefulLinks.addAsync('NT2 schrijven', 'https://docs.google.com/a')

      expect(await store.usefulLinks.deleteAsync('nope')).toEqual([link])
      expect(await store.usefulLinks.deleteAsync(link.id)).toEqual([])
    })
  })

  describe('notes', () => {
    it('addAsync puts the new note first', async () => {
      await store.notes.addAsync('Eerste', 'tekst')

      const notes = await store.notes.addAsync('Tweede', 'meer tekst')

      expect(notes.map(n => n.title)).toEqual(['Tweede', 'Eerste'])
      expect(notes[0]).toEqual({ id: expect.any(String), title: 'Tweede', text: 'meer tekst', createdAt: NOW, updatedAt: NOW })
    })

    it('updateAsync changes the text and updatedAt, and keeps createdAt', async () => {
      const [note] = await store.notes.addAsync('Eerste', 'tekst')
      vi.setSystemTime(new Date('2026-12-17T08:00:00.000Z'))

      const notes = await store.notes.updateAsync(note.id, { text: 'nieuwe tekst' })

      expect(notes).toEqual([{ ...note, text: 'nieuwe tekst', updatedAt: '2026-12-17T08:00:00.000Z' }])
      expect(await store.notes.getAllAsync()).toEqual(notes)
    })

    it('deleteAsync removes the note, and an unknown id changes nothing', async () => {
      const [note] = await store.notes.addAsync('Eerste', 'tekst')

      expect(await store.notes.deleteAsync('nope')).toEqual([note])
      expect(await store.notes.deleteAsync(note.id)).toEqual([])
    })
  })

  describe('grammar topics', () => {
    it('keeps topics apart from the notes, newest first', async () => {
      await store.grammarTopics.addAsync('De en het', 'het huis')
      const topics = await store.grammarTopics.addAsync('Om te', 'om te slapen')

      expect(topics.map(t => t.title)).toEqual(['Om te', 'De en het'])
      expect(await store.notes.getAllAsync()).toEqual([])
    })

    it('updateAsync sets updatedAt and deleteAsync removes the topic', async () => {
      const [topic] = await store.grammarTopics.addAsync('De en het', 'het huis')
      vi.setSystemTime(new Date('2026-12-17T08:00:00.000Z'))

      expect(await store.grammarTopics.updateAsync(topic.id, { title: 'Het en de' })).toEqual([{ ...topic, title: 'Het en de', updatedAt: '2026-12-17T08:00:00.000Z' }])
      expect(await store.grammarTopics.deleteAsync(topic.id)).toEqual([])
    })
  })

  describe('hard-to-hear lines', () => {
    it("addAsync keeps a video's lines sorted by start time", async () => {
      await store.hardToHear.addAsync('Het Journaal', 'Later in de video.', 30)

      const lines = await store.hardToHear.addAsync('Het Journaal', 'Eerder in de video.', 3, 4.5)

      expect(lines.map(l => l.text)).toEqual(['Eerder in de video.', 'Later in de video.'])
      expect(lines[0]).toEqual({ id: expect.any(String), text: 'Eerder in de video.', seconds: 3, endSeconds: 4.5, createdAt: NOW })
    })

    it('a line added without endSeconds has no endSeconds', async () => {
      const [line] = await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5)

      expect(line).toEqual({ id: expect.any(String), text: 'Dat zie je wel vaker.', seconds: 12.5, createdAt: NOW })
      expect((await store.hardToHear.getForVideoAsync('Het Journaal'))[0]).toEqual(line)
    })

    it('adding the same line (same text and start) again changes nothing', async () => {
      const lines = await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5, 14)

      expect(await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5, 20)).toEqual(lines)
    })

    it('getForVideoAsync ignores spaces and capitals in the video name', async () => {
      const lines = await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5)

      expect(await store.hardToHear.getForVideoAsync('het  JOURNAAL')).toEqual(lines)
      expect(await store.hardToHear.getForVideoAsync('Iets anders')).toEqual([])
    })

    it('getAllByVideoAsync groups the lines by video key', async () => {
      const journaal = await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5)
      const podcast = await store.hardToHear.addAsync('Podcast 1', 'Nou ja.', 2)

      expect(await store.hardToHear.getAllByVideoAsync()).toEqual({ hetjournaal: journaal, podcast1: podcast })
    })

    it('deleteAsync removes the line, and an emptied video disappears', async () => {
      const [line] = await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5)
      const podcast = await store.hardToHear.addAsync('Podcast 1', 'Nou ja.', 2)

      expect(await store.hardToHear.deleteAsync('Het Journaal', line.id)).toEqual([])
      expect(await store.hardToHear.getAllByVideoAsync()).toEqual({ podcast1: podcast })
    })

    it('deleteAsync with an unknown id changes nothing', async () => {
      const lines = await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5)

      expect(await store.hardToHear.deleteAsync('Het Journaal', 'nope')).toEqual(lines)
    })
  })

  describe('ai usage', () => {
    it('allows calls up to the limit and refuses the next one', async () => {
      for (let call = 1; call <= 50; call++) {
        expect(await store.aiUsage.tryUseAsync('2026-12-16', 50), `call ${call}`).toBe(true)
      }

      expect(await store.aiUsage.tryUseAsync('2026-12-16', 50)).toBe(false)
      expect(await store.aiUsage.tryUseAsync('2026-12-16', 50)).toBe(false)
    })

    it('counts per user', async () => {
      expect(await store.aiUsage.tryUseAsync('2026-12-16', 1)).toBe(true)
      expect(await store.aiUsage.tryUseAsync('2026-12-16', 1)).toBe(false)

      expect(await otherUserStore.aiUsage.tryUseAsync('2026-12-16', 1)).toBe(true)
    })

    it('starts a new date at 0', async () => {
      expect(await store.aiUsage.tryUseAsync('2026-12-16', 1)).toBe(true)
      expect(await store.aiUsage.tryUseAsync('2026-12-16', 1)).toBe(false)

      expect(await store.aiUsage.tryUseAsync('2026-12-17', 1)).toBe(true)
    })

    it('lets exactly the limit through when calls come at the same time', async () => {
      const results = await Promise.all(Array.from({ length: 5 }, () => store.aiUsage.tryUseAsync('2026-12-16', 3)))

      expect(results.filter(Boolean)).toHaveLength(3)
    })
  })

  describe('settings', () => {
    it('has no Bedrock settings until they are saved, keeps the last saved ones, and clears them', async () => {
      expect(await store.settings.getBedrockAsync()).toBeNull()

      await store.settings.setBedrockAsync({ apiKey: 'first', region: 'us-east-1' })
      await store.settings.setBedrockAsync({ apiKey: 'second', region: 'eu-west-1' })
      expect(await store.settings.getBedrockAsync()).toEqual({ apiKey: 'second', region: 'eu-west-1' })

      await store.settings.clearBedrockAsync()
      expect(await store.settings.getBedrockAsync()).toBeNull()
    })

    it('has no Drive bucket until it is connected, and a second save replaces the first', async () => {
      expect(await store.settings.getDriveBucketAsync()).toBeNull()

      await store.settings.setDriveBucketAsync({ email: 'one@example.com', refreshToken: 'first' })
      expect(await store.settings.getDriveBucketAsync()).toEqual({ email: 'one@example.com', refreshToken: 'first' })

      await store.settings.setDriveBucketAsync({ email: 'two@example.com', refreshToken: 'second' })
      await store.settings.setBedrockAsync({ apiKey: 'key', region: 'eu-west-1' })

      expect(await store.settings.getDriveBucketAsync()).toEqual({ email: 'two@example.com', refreshToken: 'second' })
      expect(await store.settings.getBedrockAsync()).toEqual({ apiKey: 'key', region: 'eu-west-1' })
    })
  })

  describe('users', () => {
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

    it('getByEmailAsync ignores case and returns null for an unknown email', async () => {
      const added = await store.users.addAsync('Ann@Example.com')

      const found = await store.users.getByEmailAsync('ann@example.COM')

      expect(found).toEqual(added)
      expect(found?.email).toBe('ann@example.com')
      expect(await store.users.getByEmailAsync('nobody@example.com')).toBeNull()
    })

    it('addAsync makes a non-admin, enabled user with an id and the current time', async () => {
      const user = await store.users.addAsync('ann@example.com')

      expect(user.id).toMatch(UUID)
      expect(user).toEqual({ id: user.id, email: 'ann@example.com', isAdmin: false, createdAt: NOW })
      expect(user).not.toHaveProperty('disabled')
    })

    it('addAsync refuses an email that is taken, whatever its case', async () => {
      await store.users.addAsync('ann@example.com')

      await expect(store.users.addAsync('ANN@example.com')).rejects.toBeInstanceOf(UserEmailTakenError)
      expect(await store.users.listAsync()).toHaveLength(1)
    })

    it('getByIdAsync finds a user and returns null for an unknown id', async () => {
      const user = await store.users.addAsync('ann@example.com')

      expect(await store.users.getByIdAsync(user.id)).toEqual(user)
      expect(await store.users.getByIdAsync('unknown')).toBeNull()
    })

    it('listAsync is sorted by email', async () => {
      await store.users.addAsync('carl@example.com')
      await store.users.addAsync('ann@example.com')
      await store.users.addAsync('bea@example.com')

      expect((await store.users.listAsync()).map(u => u.email)).toEqual([
        'ann@example.com',
        'bea@example.com',
        'carl@example.com',
      ])
    })

    it('setDisabledAsync disables and enables one user and leaves the others alone', async () => {
      const ann = await store.users.addAsync('ann@example.com')
      const bea = await store.users.addAsync('bea@example.com')

      const disabled = await store.users.setDisabledAsync(ann.id, true)
      expect(disabled).toEqual({ ...ann, disabled: true })
      expect(await store.users.getByIdAsync(bea.id)).toEqual(bea)

      const enabled = await store.users.setDisabledAsync(ann.id, false)
      expect(enabled).toEqual(ann)
      expect(enabled).not.toHaveProperty('disabled')
      expect(await store.users.getByIdAsync(ann.id)).not.toHaveProperty('disabled')
    })

    it('setDisabledAsync returns null for an unknown id', async () => {
      expect(await store.users.setDisabledAsync('unknown', true)).toBeNull()
    })

    it('setPasswordHashAsync marks the user hasPassword and never exposes the hash', async () => {
      const ann = await store.users.addAsync('ann@example.com')
      const bea = await store.users.addAsync('bea@example.com')

      const updated = await store.users.setPasswordHashAsync(ann.id, 'scrypt$aa$bb')

      expect(updated).toEqual({ ...ann, hasPassword: true })
      const users = [
        updated,
        await store.users.getByIdAsync(ann.id),
        await store.users.getByEmailAsync('ann@example.com'),
        (await store.users.listAsync()).find(user => user.id === ann.id),
      ]
      for (const user of users) {
        expect(user).toHaveProperty('hasPassword', true)
        expect(user).not.toHaveProperty('passwordHash')
      }
      expect(await store.users.getByIdAsync(bea.id)).toEqual(bea)
      expect(await store.users.getByIdAsync(bea.id)).not.toHaveProperty('hasPassword')
    })

    it('getPasswordHashAsync returns the stored hash, and null without one', async () => {
      const ann = await store.users.addAsync('ann@example.com')
      const bea = await store.users.addAsync('bea@example.com')
      await store.users.setPasswordHashAsync(ann.id, 'scrypt$aa$bb')

      expect(await store.users.getPasswordHashAsync(ann.id)).toBe('scrypt$aa$bb')
      expect(await store.users.getPasswordHashAsync(bea.id)).toBeNull()
    })

    it('setPasswordHashAsync replaces an earlier hash and keeps other fields', async () => {
      const ann = await store.users.addAsync('ann@example.com')
      await store.users.setDisabledAsync(ann.id, true)
      await store.users.setPasswordHashAsync(ann.id, 'scrypt$aa$bb')

      const updated = await store.users.setPasswordHashAsync(ann.id, 'scrypt$cc$dd')

      expect(updated).toEqual({ ...ann, disabled: true, hasPassword: true })
      expect(await store.users.getPasswordHashAsync(ann.id)).toBe('scrypt$cc$dd')
    })

    it('password hash methods return null for an unknown id', async () => {
      expect(await store.users.setPasswordHashAsync('unknown', 'scrypt$aa$bb')).toBeNull()
      expect(await store.users.getPasswordHashAsync('unknown')).toBeNull()
    })

    it('setDriveFoldersAsync sets only the drive folders', async () => {
      const ann = await store.users.addAsync('ann@example.com')
      const folders = { root: 'r', listening: 'l', vocabulary: 'v', bin: 'b' }

      const updated = await store.users.setDriveFoldersAsync(ann.id, folders)

      expect(updated).toEqual({ ...ann, driveFolders: folders })
      expect(await store.users.getByIdAsync(ann.id)).toEqual({ ...ann, driveFolders: folders })
      expect(await store.users.setDriveFoldersAsync('unknown', folders)).toBeNull()
    })

    it('setPreferencesAsync merges per key and removes a key set to undefined', async () => {
      const ann = await store.users.addAsync('ann@example.com')

      expect(await store.users.setPreferencesAsync(ann.id, { theme: 'donker' })).toEqual({ theme: 'donker' })
      expect(await store.users.setPreferencesAsync(ann.id, { videoSize: 'groot' })).toEqual({ theme: 'donker', videoSize: 'groot' })
      expect(await store.users.setPreferencesAsync(ann.id, { theme: undefined })).toEqual({ videoSize: 'groot' })
      expect((await store.users.getByIdAsync(ann.id))?.preferences).toEqual({ videoSize: 'groot' })
    })

    it('setPreferencesAsync returns null for an unknown id', async () => {
      expect(await store.users.setPreferencesAsync('unknown', { theme: 'licht' })).toBeNull()
    })

    it('ensureAdminAsync creates a missing admin', async () => {
      const admin = await store.users.ensureAdminAsync('Boss@Example.com')

      expect(admin).toEqual({ id: admin.id, email: 'boss@example.com', isAdmin: true, createdAt: NOW })
      expect(admin.id).toMatch(UUID)
    })

    it('ensureAdminAsync makes an existing user admin and changes nothing when run twice', async () => {
      const ann = await store.users.addAsync('ann@example.com')

      const first = await store.users.ensureAdminAsync('ann@example.com')
      const second = await store.users.ensureAdminAsync('ann@example.com')

      expect(first).toEqual({ ...ann, isAdmin: true })
      expect(second).toEqual(first)
      expect(await store.users.listAsync()).toEqual([first])
    })
  })

  describe('data per user', () => {
    it('another user does not see a phrase, and can add the same one', async () => {
      const fiets = await store.phrases.insertAsync(newPhrase('fiets'))

      expect(await otherUserStore.phrases.getAllAsync()).toEqual([])
      expect(await otherUserStore.phrases.findByNormalizedWordAsync('fiets')).toBeNull()
      const theirs = await otherUserStore.phrases.insertAsync(newPhrase('fiets'))

      expect(theirs.id).not.toBe(fiets.id)
      expect(await store.phrases.getAllAsync()).toEqual([fiets])
      expect(await otherUserStore.phrases.getAllAsync()).toEqual([theirs])
    })

    it("another user cannot update or delete a phrase, and A's phrase stays as it was", async () => {
      const fiets = await store.phrases.insertAsync(newPhrase('fiets'))

      expect(await otherUserStore.phrases.updateAsync(fiets.id, { isFavorite: true })).toBeNull()
      expect(await otherUserStore.phrases.deleteAsync(fiets.id)).toBeNull()

      expect(await store.phrases.getAllAsync()).toEqual([fiets])
    })

    it('renameTagAsync and deleteTagAsync change only the phrases of the caller', async () => {
      const mine = await store.phrases.insertAsync(newPhrase('a', { tags: ['werk'] }))
      const theirs = await otherUserStore.phrases.insertAsync(newPhrase('b', { tags: ['werk'] }))

      expect(await store.phrases.renameTagAsync('werk', 'kantoor')).toBe(1)
      expect(await otherUserStore.phrases.getAllAsync()).toEqual([theirs])

      expect(await otherUserStore.phrases.deleteTagAsync('werk')).toBe(1)
      expect((await store.phrases.getAllAsync())[0]).toMatchObject({ id: mine.id, tags: ['kantoor'] })
    })

    it('practice days are per user: both can mark the same date, and unmarking leaves the other', async () => {
      await store.practiceLog.markDateAsync('luisteren', '2026-09-19')

      expect(await otherUserStore.practiceLog.getDatesAsync('luisteren')).toEqual([])
      expect(await otherUserStore.practiceLog.markDateAsync('luisteren', '2026-09-19')).toEqual(['2026-09-19'])
      expect(await otherUserStore.practiceLog.unmarkDateAsync('luisteren', '2026-09-19')).toEqual([])

      expect(await store.practiceLog.getDatesAsync('luisteren')).toEqual(['2026-09-19'])
    })

    type Item = { id: string }
    interface ListAccess {
      addAsync(s: UserStore): Promise<Item[]>
      getAllAsync(s: UserStore): Promise<Item[]>
      updateAsync(s: UserStore, id: string): Promise<Item[]>
      deleteAsync(s: UserStore, id: string): Promise<Item[]>
    }
    const listStores: [name: string, access: ListAccess][] = [
      ['listening links', {
        addAsync: s => s.listeningLinks.addAsync('Journaal', 'https://youtu.be/a'),
        getAllAsync: s => s.listeningLinks.getAllAsync(),
        updateAsync: (s, id) => s.listeningLinks.updateAsync(id, { positionSeconds: 10 }),
        deleteAsync: (s, id) => s.listeningLinks.deleteAsync(id),
      }],
      ['language islands', {
        addAsync: s => s.languageIslands.addAsync('How are you?'),
        getAllAsync: s => s.languageIslands.getAllAsync(),
        updateAsync: (s, id) => s.languageIslands.updateAsync(id, { english: 'Changed' }),
        deleteAsync: (s, id) => s.languageIslands.deleteAsync(id),
      }],
      ['useful links', {
        addAsync: s => s.usefulLinks.addAsync('NT2 schrijven', 'https://docs.google.com/a'),
        getAllAsync: s => s.usefulLinks.getAllAsync(),
        updateAsync: (s, id) => s.usefulLinks.updateAsync(id, { title: 'Changed' }),
        deleteAsync: (s, id) => s.usefulLinks.deleteAsync(id),
      }],
      ['notes', {
        addAsync: s => s.notes.addAsync('Eerste', 'tekst'),
        getAllAsync: s => s.notes.getAllAsync(),
        updateAsync: (s, id) => s.notes.updateAsync(id, { text: 'Changed' }),
        deleteAsync: (s, id) => s.notes.deleteAsync(id),
      }],
      ['grammar topics', {
        addAsync: s => s.grammarTopics.addAsync('Eerste', 'tekst'),
        getAllAsync: s => s.grammarTopics.getAllAsync(),
        updateAsync: (s, id) => s.grammarTopics.updateAsync(id, { text: 'Changed' }),
        deleteAsync: (s, id) => s.grammarTopics.deleteAsync(id),
      }],
    ]

    it.each(listStores)('%s: another user does not see the item, and cannot change or delete it', async (_listName, list) => {
      const mine = await list.addAsync(store)

      expect(await list.getAllAsync(otherUserStore)).toEqual([])
      expect(await list.updateAsync(otherUserStore, mine[0].id)).toEqual([])
      expect(await list.deleteAsync(otherUserStore, mine[0].id)).toEqual([])

      expect(await list.getAllAsync(store)).toEqual(mine)
    })

    it('hard-to-hear lines are per user', async () => {
      const mine = await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5)

      expect(await otherUserStore.hardToHear.getForVideoAsync('Het Journaal')).toEqual([])
      expect(await otherUserStore.hardToHear.getAllByVideoAsync()).toEqual({})
      const theirs = await otherUserStore.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5)
      expect(theirs).toHaveLength(1)
      expect(theirs[0].id).not.toBe(mine[0].id)

      expect(await otherUserStore.hardToHear.deleteAsync('Het Journaal', mine[0].id)).toEqual(theirs)
      expect(await store.hardToHear.getForVideoAsync('Het Journaal')).toEqual(mine)
    })
  })

  it('a change in one list leaves the other lists alone', async () => {
    const fiets = await store.phrases.insertAsync(newPhrase('fiets'))
    await store.practiceLog.markDateAsync('luisteren', '2026-09-19')
    const links = await store.listeningLinks.addAsync('Journaal', 'https://youtu.be/a')
    const islands = await store.languageIslands.addAsync('How are you?')
    const usefulLinks = await store.usefulLinks.addAsync('NT2 schrijven', 'https://docs.google.com/a')
    const [note] = await store.notes.addAsync('Eerste', 'tekst')
    const lines = await store.hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5)

    const auto = await store.phrases.insertAsync(newPhrase('auto', { updatedAt: '2026-02-01T00:00:00.000Z' }))
    await store.notes.deleteAsync(note.id)

    expect(await store.phrases.getAllAsync()).toEqual([auto, fiets])
    expect(await store.practiceLog.getDatesAsync('luisteren')).toEqual(['2026-09-19'])
    expect(await store.listeningLinks.getAllAsync()).toEqual(links)
    expect(await store.languageIslands.getAllAsync()).toEqual(islands)
    expect(await store.usefulLinks.getAllAsync()).toEqual(usefulLinks)
    expect(await store.notes.getAllAsync()).toEqual([])
    expect(await store.hardToHear.getForVideoAsync('Het Journaal')).toEqual(lines)
  })
})
