// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Readable } from 'stream'
import { NextRequest, NextResponse } from 'next/server'
import { TEST_USER, loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const {
  requireUserMock, requireAdminMock, requireFoldersMock, isInsideMock, usageMock, filesListMock, filesGetMock, filesUpdateMock, userFilesCreateMock, userFilesUpdateMock, userClientTokenMock, getBucketMock, bedrockConfigMock, bedrockChatMock,
} = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  requireAdminMock: vi.fn(),
  requireFoldersMock: vi.fn(),
  isInsideMock: vi.fn(),
  usageMock: vi.fn(),
  filesListMock: vi.fn(),
  filesGetMock: vi.fn(),
  filesUpdateMock: vi.fn(),
  userFilesCreateMock: vi.fn(),
  userFilesUpdateMock: vi.fn(),
  userClientTokenMock: vi.fn(),
  getBucketMock: vi.fn(),
  bedrockConfigMock: vi.fn(),
  bedrockChatMock: vi.fn(),
}))

vi.mock('@/app/lib/currentUser', () => ({ requireUserAsync: requireUserMock, requireAdminAsync: requireAdminMock }))
vi.mock('@/app/lib/config', () => ({ config: { database: {} } }))
vi.mock('@/app/lib/userFolders', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/userFolders')>()),
  requireUserFoldersAsync: requireFoldersMock,
}))
vi.mock('@/app/lib/driveFolder', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/driveFolder')>()),
  isInsideFolderAsync: isInsideMock,
  getFolderUsageBytesAsync: usageMock,
}))
vi.mock('@/app/lib/store', () => ({ store: { settings: { getDriveBucketAsync: getBucketMock } } }))
vi.mock('@/app/lib/driveClient', () => ({
  getDriveClient: () => ({ files: { list: filesListMock, get: filesGetMock, update: filesUpdateMock } }),
  getUserDriveClient: (token: string) => {
    userClientTokenMock(token)
    return { files: { create: userFilesCreateMock, update: userFilesUpdateMock } }
  },
}))
vi.mock('@/app/lib/bedrockSettings', () => ({ getBedrockConfigAsync: bedrockConfigMock }))
vi.mock('@/app/lib/bedrockChat', () => ({ bedrockChatAsync: bedrockChatMock, createBedrockClient: () => ({}) }))

import { GET as listTopics, POST as addPicture } from '../api/vocabulary/route'
import { POST as describePicture } from '../api/vocabulary/describe/route'
import { AI_DAILY_LIMIT, AI_LIMIT_REACHED } from '../lib/aiUsage'
import { STORAGE_FULL, STORAGE_LIMIT_BYTES } from '../lib/storageQuota'
import { GET as getImage, DELETE as deleteImage, PUT as putImageText } from '../api/vocabulary/image/[id]/route'
import { GET as getText } from '../api/vocabulary/text/[id]/route'
import { GET as getFolder } from '../api/vocabulary/folder/route'

const DRIVE_NOT_CONNECTED = 'Drive is niet gekoppeld. Vraag de beheerder om Drive te koppelen.'
const FOLDERS = { root: 'root-a', listening: 'listen-a', vocabulary: 'vocab-a', bin: 'bin-a' }
const BUCKET = { email: 'bucket@example.com', refreshToken: 'bucket-token' }

const withId = (handler: typeof getImage | typeof deleteImage, id: string) =>
  handler(new NextRequest(`http://localhost/api/vocabulary/x/${id}`), { params: Promise.resolve({ id }) })

const VALID_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345'

function postForm(handler: (req: NextRequest) => Promise<Response>, fields: Record<string, string>, file: Blob | null = new Blob(['jpg'], { type: 'image/jpeg' })) {
  const form = new FormData()
  if (file) form.append('file', file, 'afbeelding.jpg')
  for (const [key, value] of Object.entries(fields)) form.append(key, value)
  return handler(new NextRequest('http://localhost/api/vocabulary', { method: 'POST', body: form }))
}

beforeEach(() => {
  vi.resetAllMocks()
  requireUserMock.mockImplementation(async () => loggedInAs())
  // The shared route tests only set the user check, so the folder route's admin check answers the same unless a test sets it.
  requireAdminMock.mockImplementation(() => requireUserMock())
  requireFoldersMock.mockResolvedValue({ folders: FOLDERS })
  isInsideMock.mockResolvedValue(true)
  usageMock.mockResolvedValue(0)
})

const putText = (id: string) => putImageText(
  new NextRequest(`http://localhost/api/vocabulary/image/${id}`, { method: 'PUT', body: JSON.stringify({ text: 'x' }) }),
  { params: Promise.resolve({ id }) },
)

const driveRoutes = () => [
  () => listTopics(),
  () => postForm(addPicture, { name: 'kom', topic: 'Keuken', text: 'de kom' }),
  () => withId(getImage, VALID_ID),
  () => withId(deleteImage, VALID_ID),
  () => putText(VALID_ID),
  () => withId(getText, VALID_ID),
  () => getFolder(),
]

const everyRoute = () => [() => postForm(describePicture, {}), ...driveRoutes()]

const expectNoDriveOrAiCalls = () => {
  expect(filesListMock).not.toHaveBeenCalled()
  expect(filesGetMock).not.toHaveBeenCalled()
  expect(filesUpdateMock).not.toHaveBeenCalled()
  expect(userFilesCreateMock).not.toHaveBeenCalled()
  expect(userFilesUpdateMock).not.toHaveBeenCalled()
  expect(getBucketMock).not.toHaveBeenCalled()
  expect(bedrockChatMock).not.toHaveBeenCalled()
  expect(requireFoldersMock).not.toHaveBeenCalled()
  expect(isInsideMock).not.toHaveBeenCalled()
}

describe('login and access', () => {
  it('answers 401 on every route when logged out', async () => {
    requireUserMock.mockImplementation(async () => loggedOut())

    for (const call of everyRoute()) expect((await call()).status).toBe(401)
    expectNoDriveOrAiCalls()
  })

  it('answers 403 on every route for a user without access', async () => {
    requireUserMock.mockImplementation(async () => noAccess())

    for (const call of everyRoute()) expect((await call()).status).toBe(403)
    expectNoDriveOrAiCalls()
  })
})

describe('Drive folders of the user', () => {
  const notConnected = { response: NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 }) }
  const notSet = { response: NextResponse.json({ error: 'niet ingesteld' }, { status: 501 }) }

  it('passes the folders response of requireUserFoldersAsync on as it is, on every Drive route, without asking Drive', async () => {
    for (const response of [notConnected, notSet]) {
      requireFoldersMock.mockResolvedValue(response)

      for (const call of driveRoutes()) expect((await call()).status).toBe(response.response.status)
    }

    expect(requireFoldersMock).toHaveBeenCalledWith(TEST_USER)
    expect(isInsideMock).not.toHaveBeenCalled()
    expect(filesListMock).not.toHaveBeenCalled()
    expect(filesGetMock).not.toHaveBeenCalled()
    expect(filesUpdateMock).not.toHaveBeenCalled()
    expect(userFilesCreateMock).not.toHaveBeenCalled()
    expect(userFilesUpdateMock).not.toHaveBeenCalled()
  })
})

describe('GET /api/vocabulary', () => {
  it('returns the topics of the Afbeeldingen folder of the logged-in user', async () => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'vocab-a'")
      ? [{ id: 'f1', name: 'Keuken', mimeType: 'application/vnd.google-apps.folder' }]
      : [{ id: 'p1', name: 'pan.jpg', mimeType: 'image/jpeg' }] } }))

    const res = await listTopics()

    expect(await res.json()).toEqual([{ name: 'Keuken', pictures: [{ id: 'p1', name: 'pan.jpg', topic: 'Keuken', textFileId: null }] }])
  })
})

describe('GET /api/vocabulary/folder', () => {
  beforeEach(() => {
    requireAdminMock.mockImplementation(async () => loggedInAs({ ...TEST_USER, isAdmin: true }))
  })

  it('returns the Drive link of the Afbeeldingen folder of the admin', async () => {
    const res = await getFolder()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ url: 'https://drive.google.com/drive/folders/vocab-a' })
  })

  it('returns 403 for a user who is not an admin', async () => {
    requireAdminMock.mockImplementation(async () => noAccess())

    const res = await getFolder()

    expect(res.status).toBe(403)
    expect(requireFoldersMock).not.toHaveBeenCalled()
  })

  it('requires login', async () => {
    requireAdminMock.mockImplementation(async () => loggedOut())

    expect((await getFolder()).status).toBe(401)
  })
})

describe('GET /api/vocabulary/image/[id]', () => {
  it('streams an image inside the Afbeeldingen folder of the logged-in user', async () => {
    filesGetMock.mockResolvedValue({ data: Readable.from(['img']), headers: { 'content-type': 'image/png' }, status: 200 })

    const res = await withId(getImage, VALID_ID)

    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
    expect(isInsideMock).toHaveBeenCalledWith(VALID_ID, 'vocab-a')
  })

  it('answers 404 without asking Drive for the file of another user', async () => {
    isInsideMock.mockResolvedValue(false)

    expect((await withId(getImage, VALID_ID)).status).toBe(404)
    expect(filesGetMock).not.toHaveBeenCalled()
  })

  it('refuses a file that is not an image', async () => {
    filesGetMock.mockResolvedValue({ data: Readable.from(['x']), headers: { 'content-type': 'video/mp4' }, status: 200 })

    expect((await withId(getImage, VALID_ID)).status).toBe(415)
  })

  it('refuses an id that is not a Drive id', async () => {
    expect((await withId(getImage, '../etc')).status).toBe(400)
  })
})

describe('DELETE /api/vocabulary/image/[id]', () => {
  const FOLDER = 'application/vnd.google-apps.folder'

  function mockFolder() {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'vocab-a'")
      ? [{ id: 'f1', name: 'Keuken', mimeType: FOLDER }]
      : [{ id: VALID_ID, name: 'pan.jpg', mimeType: 'image/jpeg' }] } }))
  }

  it('moves the picture to the Afvalbak folder of the logged-in user', async () => {
    mockFolder()
    filesUpdateMock.mockResolvedValue({ data: {} })

    const res = await withId(deleteImage, VALID_ID)

    expect(res.status).toBe(200)
    expect(filesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: VALID_ID, addParents: 'bin-a', removeParents: 'f1' }))
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('returns 404 for a file that is not a picture in the folder', async () => {
    mockFolder()

    expect((await withId(deleteImage, 'someOtherFile123')).status).toBe(404)
    expect(filesUpdateMock).not.toHaveBeenCalled()
  })

  it('returns 500 when Drive refuses the move', async () => {
    mockFolder()
    filesUpdateMock.mockRejectedValue(new Error('insufficientFilePermissions'))

    const res = await withId(deleteImage, VALID_ID)

    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('Kon de afbeelding niet naar de Afvalbak verplaatsen.')
  })

  it('refuses a bad id', async () => {
    expect((await withId(deleteImage, '../etc')).status).toBe(400)
  })
})

describe('PUT /api/vocabulary/image/[id]', () => {
  const put = (id: string, body: unknown) => putImageText(
    new NextRequest(`http://localhost/api/vocabulary/image/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  )

  beforeEach(() => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'vocab-a'")
      ? [{ id: 'f1', name: 'Keuken', mimeType: 'application/vnd.google-apps.folder' }]
      : [{ id: VALID_ID, name: 'pan.jpg', mimeType: 'image/jpeg' }, { id: 'txt1', name: 'pan.txt', mimeType: 'text/plain' }] } }))
    getBucketMock.mockResolvedValue(BUCKET)
    userFilesUpdateMock.mockResolvedValue({ data: { id: 'txt1' } })
  })

  it('saves the trimmed meaning in the picture\'s .txt', async () => {
    const res = await put(VALID_ID, { text: '  de koekenpan  ' })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ text: 'de koekenpan', textFileId: 'txt1' })
    expect(userFilesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: 'txt1', media: { mimeType: 'text/plain', body: 'de koekenpan' } }))
  })

  it('requires a good id and text', async () => {
    expect((await put('../etc', { text: 'x' })).status).toBe(400)
    expect((await put(VALID_ID, { text: '  ' })).status).toBe(400)
    expect((await put(VALID_ID, { text: 3 })).status).toBe(400)
    expect(userFilesUpdateMock).not.toHaveBeenCalled()
  })

  it('returns 404 for a file that is not a picture in the folder', async () => {
    expect((await put('someOtherFile123', { text: 'x' })).status).toBe(404)
    expect(userFilesUpdateMock).not.toHaveBeenCalled()
  })

  it('saves with the Drive bucket token', async () => {
    await put(VALID_ID, { text: 'x' })

    expect(userClientTokenMock).toHaveBeenCalledWith(BUCKET.refreshToken)
  })

  it('answers 503 when Drive is not connected, or when Google refuses the bucket token', async () => {
    getBucketMock.mockResolvedValueOnce(null)
    const notConnected = await put(VALID_ID, { text: 'x' })
    expect(notConnected.status).toBe(503)
    expect((await notConnected.json()).error).toBe(DRIVE_NOT_CONNECTED)
    expect(userFilesUpdateMock).not.toHaveBeenCalled()

    userFilesUpdateMock.mockRejectedValue({ response: { data: { error: 'invalid_grant' } } })
    const revoked = await put(VALID_ID, { text: 'x' })
    expect(revoked.status).toBe(503)
    expect((await revoked.json()).error).toBe(DRIVE_NOT_CONNECTED)
  })

  it('returns 500 when Drive fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    userFilesUpdateMock.mockRejectedValue(new Error('boom'))

    expect((await put(VALID_ID, { text: 'x' })).status).toBe(500)
  })
})

describe('GET /api/vocabulary/text/[id]', () => {
  it('returns the text of a .txt inside the Afbeeldingen folder of the logged-in user', async () => {
    filesGetMock.mockImplementation(({ fields, alt }: { fields?: string; alt?: string }) =>
      Promise.resolve({ data: alt === 'media' ? 'de pan' : fields === 'name' ? { name: 'pan.txt' } : { mimeType: 'text/plain' } }))

    const res = await withId(getText, VALID_ID)

    expect(await res.json()).toEqual({ text: 'de pan' })
    expect(isInsideMock).toHaveBeenCalledWith(VALID_ID, 'vocab-a')
  })

  it('answers 404 without asking Drive for the file of another user', async () => {
    isInsideMock.mockResolvedValue(false)

    expect((await withId(getText, VALID_ID)).status).toBe(404)
    expect(filesGetMock).not.toHaveBeenCalled()
  })

  it('refuses a file that is not a .txt', async () => {
    filesGetMock.mockResolvedValue({ data: { name: 'pan.jpg' } })

    expect((await withId(getText, VALID_ID)).status).toBe(415)
  })
})

describe('POST /api/vocabulary', () => {
  const fields = { name: 'kom', topic: 'Keuken', text: 'de kom – the bowl' }

  beforeEach(() => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'vocab-a'")
      ? [{ id: 'f1', name: 'Keuken', mimeType: 'application/vnd.google-apps.folder' }]
      : [{ id: 'p1', name: 'pan.jpg', mimeType: 'image/jpeg' }] } }))
    getBucketMock.mockResolvedValue(BUCKET)
    userFilesCreateMock.mockResolvedValue({ data: { id: 'new' } })
  })

  it('saves the picture and its .txt in the topic folder of the logged-in user', async () => {
    const res = await postForm(addPicture, fields)

    expect(res.status).toBe(200)
    expect(userFilesCreateMock.mock.calls.map(([args]) => args.requestBody)).toEqual([
      { name: 'kom.jpg', parents: ['f1'] },
      { name: 'kom.txt', parents: ['f1'] },
    ])
  })

  it('makes a new topic folder inside the Afbeeldingen folder of the logged-in user', async () => {
    userFilesCreateMock.mockImplementation(({ requestBody }) => Promise.resolve({ data: { id: requestBody.mimeType ? 'tuin' : 'x' } }))

    await postForm(addPicture, { ...fields, topic: 'Tuin' })

    expect(userFilesCreateMock.mock.calls[0][0].requestBody).toMatchObject({ name: 'Tuin', parents: ['vocab-a'] })
    expect(userFilesCreateMock.mock.calls[1][0].requestBody).toEqual({ name: 'kom.jpg', parents: ['tuin'] })
  })

  it('refuses a bad name, a bad topic, the Afvalbak, no text and no picture', async () => {
    expect((await postForm(addPicture, { ...fields, name: '../kom' })).status).toBe(400)
    expect((await postForm(addPicture, { ...fields, topic: '' })).status).toBe(400)
    expect((await postForm(addPicture, { ...fields, topic: 'afvalbak' })).status).toBe(400)
    expect((await postForm(addPicture, { ...fields, text: '  ' })).status).toBe(400)
    expect((await postForm(addPicture, fields, null)).status).toBe(400)
    expect((await postForm(addPicture, fields, new Blob(['x'], { type: 'image/heic' }))).status).toBe(415)
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('returns 409 when the name is taken in that topic', async () => {
    const res = await postForm(addPicture, { ...fields, name: 'pan' })

    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain('pan')
  })

  it('saves with the Drive bucket token', async () => {
    await postForm(addPicture, fields)

    expect(userClientTokenMock).toHaveBeenCalledWith(BUCKET.refreshToken)
  })

  it('answers 503 when Drive is not connected, or when Google refuses the bucket token', async () => {
    getBucketMock.mockResolvedValueOnce(null)
    const notConnected = await postForm(addPicture, fields)
    expect(notConnected.status).toBe(503)
    expect((await notConnected.json()).error).toBe(DRIVE_NOT_CONNECTED)
    expect(userFilesCreateMock).not.toHaveBeenCalled()

    userFilesCreateMock.mockRejectedValue({ response: { data: { error: 'invalid_grant' } } })
    const revoked = await postForm(addPicture, fields)
    expect(revoked.status).toBe(503)
    expect((await revoked.json()).error).toBe(DRIVE_NOT_CONNECTED)
  })

  it('answers 413 over 3 GB without writing anything, counting the picture and leaving the Afvalbak out', async () => {
    usageMock.mockResolvedValue(STORAGE_LIMIT_BYTES - 2)

    const res = await postForm(addPicture, fields)

    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: STORAGE_FULL })
    expect(usageMock).toHaveBeenCalledWith('root-a', ['bin-a'])
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('does not check the quota for a request that fails its input checks', async () => {
    await postForm(addPicture, { ...fields, name: '../kom' })

    expect(usageMock).not.toHaveBeenCalled()
  })

  it('returns 500 when Drive fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    userFilesCreateMock.mockRejectedValue(new Error('boom'))

    expect((await postForm(addPicture, fields)).status).toBe(500)
  })
})

describe('POST /api/vocabulary/describe', () => {
  beforeEach(() => {
    bedrockConfigMock.mockResolvedValue({ bedrock: { apiKey: 'k', region: 'eu-west-1' }, source: 'config' })
  })

  it('sends the picture to Claude and returns the drafted name and meaning', async () => {
    bedrockChatMock.mockResolvedValue('naam: kom\nde kom – the bowl')

    const res = await postForm(describePicture, {})

    expect(await res.json()).toEqual({ name: 'kom', text: 'de kom – the bowl' })
    const content = bedrockChatMock.mock.calls[0][3]
    expect(content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from('jpg').toString('base64') } })
  })

  it('requires Bedrock and a picture', async () => {
    bedrockConfigMock.mockResolvedValueOnce(null)
    expect((await postForm(describePicture, {})).status).toBe(500)

    expect((await postForm(describePicture, {}, null)).status).toBe(400)
    expect(bedrockChatMock).not.toHaveBeenCalled()
  })

  it('returns 502 when the AI call fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    bedrockChatMock.mockRejectedValue(new Error('throttled'))

    expect((await postForm(describePicture, {})).status).toBe(502)
  })
})

describe('POST /api/vocabulary/describe AI limit', () => {
  beforeEach(() => {
    bedrockConfigMock.mockResolvedValue({ bedrock: { apiKey: 'k', region: 'eu-west-1' }, source: 'config' })
    bedrockChatMock.mockResolvedValue('naam: kom\nde kom – the bowl')
  })

  it('lets 50 calls through a day and answers 429 on the 51st without calling Bedrock', async () => {
    let used = 0
    const tryUseAsync = vi.fn(async (_date: string, limit: number) => used < limit && ++used > 0)
    requireUserMock.mockImplementation(async () => loggedInAs(TEST_USER, { aiUsage: { tryUseAsync } }))

    for (let call = 1; call <= AI_DAILY_LIMIT; call++) {
      expect((await postForm(describePicture, {})).status, `call ${call}`).toBe(200)
    }
    bedrockChatMock.mockClear()
    const res = await postForm(describePicture, {})

    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: AI_LIMIT_REACHED })
    expect(bedrockChatMock).not.toHaveBeenCalled()
    expect(tryUseAsync).toHaveBeenLastCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), AI_DAILY_LIMIT)
  })

  it('never limits the admin and does not count the admin', async () => {
    const tryUseAsync = vi.fn().mockResolvedValue(false)
    requireUserMock.mockImplementation(async () => loggedInAs({ ...TEST_USER, isAdmin: true }, { aiUsage: { tryUseAsync } }))

    expect((await postForm(describePicture, {})).status).toBe(200)

    expect(tryUseAsync).not.toHaveBeenCalled()
  })

  it('does not count a request without a picture', async () => {
    const tryUseAsync = vi.fn().mockResolvedValue(true)
    requireUserMock.mockImplementation(async () => loggedInAs(TEST_USER, { aiUsage: { tryUseAsync } }))

    expect((await postForm(describePicture, {}, null)).status).toBe(400)

    expect(tryUseAsync).not.toHaveBeenCalled()
  })
})
