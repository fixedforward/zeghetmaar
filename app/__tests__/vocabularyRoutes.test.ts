// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Readable } from 'stream'
import { NextRequest } from 'next/server'
import { loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const {
  requireUserMock, filesListMock, filesGetMock, filesUpdateMock, userFilesCreateMock, userFilesUpdateMock, userClientTokenMock, getBucketMock, bedrockConfigMock, bedrockChatMock, config,
} = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  filesListMock: vi.fn(),
  filesGetMock: vi.fn(),
  filesUpdateMock: vi.fn(),
  userFilesCreateMock: vi.fn(),
  userFilesUpdateMock: vi.fn(),
  userClientTokenMock: vi.fn(),
  getBucketMock: vi.fn(),
  bedrockConfigMock: vi.fn(),
  bedrockChatMock: vi.fn(),
  config: { database: {} as { googleVocabularyFolder?: { folderId: string } } },
}))

vi.mock('@/app/lib/currentUser', () => ({ requireUserAsync: requireUserMock }))
vi.mock('@/app/lib/config', () => ({ config }))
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
import { GET as getImage, DELETE as deleteImage, PUT as putImageText } from '../api/vocabulary/image/[id]/route'
import { GET as getText } from '../api/vocabulary/text/[id]/route'
import { GET as getFolder } from '../api/vocabulary/folder/route'

const DRIVE_NOT_CONNECTED = 'Drive is niet gekoppeld. Vraag de beheerder om Drive te koppelen.'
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
  config.database = { googleVocabularyFolder: { folderId: 'root' } }
})

const putText = (id: string) => putImageText(
  new NextRequest(`http://localhost/api/vocabulary/image/${id}`, { method: 'PUT', body: JSON.stringify({ text: 'x' }) }),
  { params: Promise.resolve({ id }) },
)

const everyRoute = () => [
  () => listTopics(),
  () => postForm(addPicture, { name: 'kom', topic: 'Keuken', text: 'de kom' }),
  () => postForm(describePicture, {}),
  () => withId(getImage, VALID_ID),
  () => withId(deleteImage, VALID_ID),
  () => putText(VALID_ID),
  () => withId(getText, VALID_ID),
  () => getFolder(),
]

const expectNoDriveOrAiCalls = () => {
  expect(filesListMock).not.toHaveBeenCalled()
  expect(filesGetMock).not.toHaveBeenCalled()
  expect(filesUpdateMock).not.toHaveBeenCalled()
  expect(userFilesCreateMock).not.toHaveBeenCalled()
  expect(userFilesUpdateMock).not.toHaveBeenCalled()
  expect(getBucketMock).not.toHaveBeenCalled()
  expect(bedrockChatMock).not.toHaveBeenCalled()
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

describe('GET /api/vocabulary', () => {

  it('returns 501 when the folder is not configured', async () => {
    config.database = {}

    expect((await listTopics()).status).toBe(501)
  })

  it('returns the topics', async () => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'root'")
      ? [{ id: 'f1', name: 'Keuken', mimeType: 'application/vnd.google-apps.folder' }]
      : [{ id: 'p1', name: 'pan.jpg', mimeType: 'image/jpeg' }] } }))

    const res = await listTopics()

    expect(await res.json()).toEqual([{ name: 'Keuken', pictures: [{ id: 'p1', name: 'pan.jpg', topic: 'Keuken', textFileId: null }] }])
  })
})

describe('GET /api/vocabulary/folder', () => {
  it('returns the Drive link of the pictures folder', async () => {
    expect(await (await getFolder()).json()).toEqual({ url: 'https://drive.google.com/drive/folders/root' })
  })

  it('requires a configured folder', async () => {
    config.database = {}
    expect((await getFolder()).status).toBe(501)
  })
})

describe('GET /api/vocabulary/image/[id]', () => {
  it('streams an image', async () => {
    filesGetMock.mockResolvedValue({ data: Readable.from(['img']), headers: { 'content-type': 'image/png' }, status: 200 })

    const res = await withId(getImage, VALID_ID)

    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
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
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'root'")
      ? [{ id: 'f1', name: 'Keuken', mimeType: FOLDER }, { id: 'bin', name: 'Afvalbak', mimeType: FOLDER }]
      : [{ id: VALID_ID, name: 'pan.jpg', mimeType: 'image/jpeg' }] } }))
  }

  it('moves the picture to the Afvalbak', async () => {
    mockFolder()
    filesUpdateMock.mockResolvedValue({ data: {} })

    const res = await withId(deleteImage, VALID_ID)

    expect(res.status).toBe(200)
    expect(filesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: VALID_ID, addParents: 'bin', removeParents: 'f1' }))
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

  it('refuses a bad id and an unset folder', async () => {
    expect((await withId(deleteImage, '../etc')).status).toBe(400)

    config.database = {}
    expect((await withId(deleteImage, VALID_ID)).status).toBe(501)
  })
})

describe('PUT /api/vocabulary/image/[id]', () => {
  const put = (id: string, body: unknown) => putImageText(
    new NextRequest(`http://localhost/api/vocabulary/image/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  )

  beforeEach(() => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'root'")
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

  it('requires a good id, a configured folder and text', async () => {
    expect((await put('../etc', { text: 'x' })).status).toBe(400)
    expect((await put(VALID_ID, { text: '  ' })).status).toBe(400)
    expect((await put(VALID_ID, { text: 3 })).status).toBe(400)

    config.database = {}
    expect((await put(VALID_ID, { text: 'x' })).status).toBe(501)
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
  it('returns the text of a .txt', async () => {
    filesGetMock.mockImplementation(({ fields, alt }: { fields?: string; alt?: string }) =>
      Promise.resolve({ data: alt === 'media' ? 'de pan' : fields === 'name' ? { name: 'pan.txt' } : { mimeType: 'text/plain' } }))

    const res = await withId(getText, VALID_ID)

    expect(await res.json()).toEqual({ text: 'de pan' })
  })

  it('refuses a file that is not a .txt', async () => {
    filesGetMock.mockResolvedValue({ data: { name: 'pan.jpg' } })

    expect((await withId(getText, VALID_ID)).status).toBe(415)
  })
})

describe('POST /api/vocabulary', () => {
  const fields = { name: 'kom', topic: 'Keuken', text: 'de kom – the bowl' }

  beforeEach(() => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'root'")
      ? [{ id: 'f1', name: 'Keuken', mimeType: 'application/vnd.google-apps.folder' }]
      : [{ id: 'p1', name: 'pan.jpg', mimeType: 'image/jpeg' }] } }))
    getBucketMock.mockResolvedValue(BUCKET)
    userFilesCreateMock.mockResolvedValue({ data: { id: 'new' } })
  })

  it('saves the picture and its .txt in the topic folder', async () => {
    const res = await postForm(addPicture, fields)

    expect(res.status).toBe(200)
    expect(userFilesCreateMock.mock.calls.map(([args]) => args.requestBody.name)).toEqual(['kom.jpg', 'kom.txt'])
  })

  it('requires a configured folder', async () => {
    config.database = {}
    expect((await postForm(addPicture, fields)).status).toBe(501)
    expect(userFilesCreateMock).not.toHaveBeenCalled()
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
