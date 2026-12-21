// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, USER_B, addTestUserAsync, loginAs } from './helpers/testUsers'
import { PASSWORD_TOO_SHORT, verifyPasswordAsync } from '../lib/password'
import { DRIVE_NOT_CONNECTED } from '../lib/driveBucket'
import type { AppStore, AppUser, UserStore } from '../lib/store/types'

const { authMock, store, storeForUser, ensureFoldersMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
  ensureFoldersMock: vi.fn(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))
vi.mock('@/app/lib/userFolders', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/userFolders')>()),
  ensureUserFoldersAsync: ensureFoldersMock,
}))

import { GET, POST, PUT } from '../api/users/route'
import { GET as getNotes } from '../api/notes/route'

const ADMIN = 'admin@example.com'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/users', { method, body: JSON.stringify(body) })

const post = (body: unknown) => POST(request('POST', body))
const put = (body: unknown) => PUT(request('PUT', body))

describe('/api/users', () => {
  useMemoryMongoStore(store, storeForUser)

  let admin: AppUser
  let ann: AppUser

  beforeEach(async () => {
    ensureFoldersMock.mockReset()
    await store.settings.setDriveBucketAsync({ email: 'bucket@example.com', refreshToken: 'bucket-token' })
    admin = await addTestUserAsync(store, ADMIN, { isAdmin: true })
    ann = await addTestUserAsync(store, USER_A)
    loginAs(authMock, ADMIN)
  })

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
    expect((await post({ email: USER_B })).status).toBe(401)
    expect((await put({ id: ann.id, disabled: true })).status).toBe(401)
    expect((await put({ id: ann.id, password: 'a long password' })).status).toBe(401)
    expect(await store.users.getByEmailAsync(USER_B)).toBeNull()
  })

  it('answers 403 for a user who is not an admin', async () => {
    loginAs(authMock, USER_A)

    expect((await GET()).status).toBe(403)
    expect((await post({ email: USER_B })).status).toBe(403)
    expect((await put({ id: ann.id, disabled: true })).status).toBe(403)
    expect((await put({ id: ann.id, password: 'a long password' })).status).toBe(403)
    expect(await store.users.getByEmailAsync(USER_B)).toBeNull()
    expect((await store.users.getByIdAsync(ann.id))?.disabled).toBeUndefined()
    expect(await store.users.getPasswordHashAsync(ann.id)).toBeNull()
  })

  it('GET lists the users', async () => {
    const res = await GET()

    expect(res.status).toBe(200)
    expect((await res.json()).users).toEqual(await store.users.listAsync())
    expect((await store.users.listAsync()).map(user => user.email)).toEqual(expect.arrayContaining([ADMIN, USER_A]))
  })

  it('POST adds a user with a trimmed email and lists it', async () => {
    const res = await post({ email: `  ${USER_B}  ` })

    expect(res.status).toBe(201)
    const { users } = await res.json()
    expect(users.map((user: AppUser) => user.email)).toContain(USER_B)
    expect(await store.users.getByEmailAsync(USER_B)).not.toBeNull()
  })

  it('POST makes the Drive folders of the new user', async () => {
    const res = await post({ email: USER_B })

    expect(res.status).toBe(201)
    expect(ensureFoldersMock).toHaveBeenCalledTimes(1)
    expect(ensureFoldersMock.mock.calls[0][0]).toMatchObject({ email: USER_B, id: (await store.users.getByEmailAsync(USER_B))!.id })
  })

  it('POST answers 503 without a Drive bucket and adds nobody', async () => {
    const noBucket = vi.spyOn(store.settings, 'getDriveBucketAsync').mockResolvedValue(null)

    const res = await post({ email: USER_B })

    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: DRIVE_NOT_CONNECTED })
    expect(await store.users.getByEmailAsync(USER_B)).toBeNull()
    expect(ensureFoldersMock).not.toHaveBeenCalled()
    noBucket.mockRestore()
  })

  it('POST answers 500 when the folders cannot be made, and the user stays', async () => {
    ensureFoldersMock.mockRejectedValue(new Error('drive down'))

    const res = await post({ email: USER_B })

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({
      error: 'Gebruiker toegevoegd, maar de Drive-mappen zijn niet gemaakt. Ze worden gemaakt zodra die gebruiker de app opent.',
    })
    expect(await store.users.getByEmailAsync(USER_B)).not.toBeNull()
  })

  it('POST answers 409 for an email that is taken, also in another case', async () => {
    const expected = { error: 'Dit e-mailadres heeft al toegang.' }

    const same = await post({ email: USER_A })
    const otherCase = await post({ email: USER_A.toUpperCase() })

    expect(same.status).toBe(409)
    expect(await same.json()).toEqual(expected)
    expect(otherCase.status).toBe(409)
    expect(await otherCase.json()).toEqual(expected)
  })

  it('POST answers 400 for an email without @', async () => {
    const res = await post({ email: 'nobody' })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Vul een geldig e-mailadres in.' })
    expect(await post({})).toHaveProperty('status', 400)
  })

  it('PUT disables a user, who then gets 403 on a data route, and enables them again', async () => {
    const disabled = await put({ id: ann.id, disabled: true })

    expect(disabled.status).toBe(200)
    expect((await disabled.json()).users.find((user: AppUser) => user.id === ann.id).disabled).toBe(true)
    loginAs(authMock, USER_A)
    expect((await getNotes()).status).toBe(403)

    loginAs(authMock, ADMIN)
    const enabled = await put({ id: ann.id, disabled: false })

    expect(enabled.status).toBe(200)
    expect((await enabled.json()).users.find((user: AppUser) => user.id === ann.id).disabled).toBeFalsy()
    loginAs(authMock, USER_A)
    expect((await getNotes()).status).toBe(200)
  })

  it('PUT refuses to disable the admin themselves', async () => {
    const res = await put({ id: admin.id, disabled: true })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Je kunt jezelf niet uitschakelen.' })
    expect((await store.users.getByIdAsync(admin.id))?.disabled).toBeUndefined()
  })

  it('PUT answers 404 for an unknown id', async () => {
    const res = await put({ id: 'unknown', disabled: true })

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Gebruiker niet gevonden.' })
  })

  it('PUT answers 400 for a bad body', async () => {
    for (const body of [{ id: ann.id }, { id: ann.id, disabled: 'true' }, { disabled: true }, {}]) {
      const res = await put(body)
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: 'Ongeldige aanvraag.' })
    }
  })

  it('PUT sets a password and answers hasPassword without the hash', async () => {
    const res = await put({ id: ann.id, password: 'a long password' })

    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).not.toContain('passwordHash')
    expect(text).not.toContain('scrypt$')
    const { users } = JSON.parse(text)
    expect(users.find((user: AppUser) => user.id === ann.id).hasPassword).toBe(true)
    expect(users.find((user: AppUser) => user.id === admin.id).hasPassword).toBeUndefined()
    const stored = await store.users.getPasswordHashAsync(ann.id)
    expect(await verifyPasswordAsync('a long password', stored!)).toBe(true)
  })

  it('PUT lets the admin set their own password', async () => {
    const res = await put({ id: admin.id, password: 'a long password' })

    expect(res.status).toBe(200)
    expect((await store.users.getByIdAsync(admin.id))?.hasPassword).toBe(true)
  })

  it('PUT answers 400 for a password that is too short', async () => {
    for (const password of ['short', 'a'.repeat(9)]) {
      const res = await put({ id: ann.id, password })

      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: PASSWORD_TOO_SHORT })
    }
    expect(await store.users.getPasswordHashAsync(ann.id)).toBeNull()
  })

  it('PUT answers 404 for a password of an unknown id', async () => {
    const res = await put({ id: 'unknown', password: 'a long password' })

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Gebruiker niet gevonden.' })
  })

  it('PUT answers 400 for a body with a password but without an id', async () => {
    const res = await put({ password: 'a long password' })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Ongeldige aanvraag.' })
  })
})
