import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useListeningUpload } from '../hooks/useListeningUpload'

const UPLOAD_URL = 'https://upload.example.com/session-1'
const FOLDERS = [
  { path: 'Series', id: 'f-series' },
  { path: 'Series/Seizoen 1', id: 'f-s1' },
]

const ok = (data: unknown) => ({ ok: true, json: () => Promise.resolve(data) } as Response)
const fail = (error: string) => ({ ok: false, json: () => Promise.resolve({ error }) } as Response)

class FakeXhr extends EventTarget {
  static instances: FakeXhr[] = []
  upload = Object.assign(new EventTarget(), { onprogress: null as null | ((event: Event) => void) })
  status = 0
  responseType = ''
  responseText = ''
  onload: null | ((event: Event) => void) = null
  onerror: null | ((event: Event) => void) = null
  open = vi.fn()
  setRequestHeader = vi.fn()
  send = vi.fn()
  private body: unknown = null

  constructor() {
    super()
    FakeXhr.instances.push(this)
  }

  get response() {
    return this.responseType === 'json' ? this.body : this.responseText
  }

  progress(loaded: number, total: number) {
    const event = Object.assign(new Event('progress'), { loaded, total, lengthComputable: true })
    this.upload.dispatchEvent(event)
    this.upload.onprogress?.(event)
  }

  respond(status: number, body: unknown) {
    this.status = status
    this.body = body
    this.responseText = JSON.stringify(body)
    const event = new Event('load')
    this.dispatchEvent(event)
    this.onload?.(event)
  }

  breakDown() {
    const event = new Event('error')
    this.dispatchEvent(event)
    this.onerror?.(event)
  }
}

const video = new File(['abc'], 'les.mp4', { type: 'video/mp4' })
const subtitle = new File(['srt'], 'ondertitels.srt', { type: 'application/x-subrip' })

const nextXhrAsync = async () => {
  await waitFor(() => expect(FakeXhr.instances.length).toBeGreaterThan(0))
  return FakeXhr.instances[0]
}

const sentJson = (call: number) => JSON.parse(vi.mocked(fetch).mock.calls[call][1]!.body as string)

function startUpload(folderPath: string, withSubtitle = false) {
  const onDone = vi.fn()
  const { result } = renderHook(() => useListeningUpload(FOLDERS, onDone))
  let done: Promise<void> = Promise.resolve()
  act(() => { done = result.current.uploadAsync({ file: video, subtitle: withSubtitle ? subtitle : null, folderPath }) })
  return { result, onDone, done: () => done }
}

describe('useListeningUpload', () => {
  beforeEach(() => {
    FakeXhr.instances = []
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    global.fetch = vi.fn().mockImplementation((url: string) =>
      Promise.resolve(url === '/api/luisteren/upload' ? ok({ uploadUrl: UPLOAD_URL, folderId: 'f-s1' }) : ok({ subtitleFileId: 's1' })))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends the id of a typed path that matches a folder of the tree, ignoring the case', async () => {
    const { done } = startUpload('series/seizoen 1')
    const xhr = await nextXhrAsync()
    await act(async () => { xhr.respond(200, { id: 'vid1' }); await done() })

    expect(fetch).toHaveBeenCalledWith('/api/luisteren/upload', expect.objectContaining({ method: 'POST' }))
    expect(sentJson(0)).toEqual({ name: 'les.mp4', size: 3, mimeType: 'video/mp4', folderId: 'f-s1' })
  })

  it('sends newFolderName for a path that is not in the tree, and neither for an empty path', async () => {
    const created = startUpload('Nieuwe serie')
    await act(async () => { (await nextXhrAsync()).respond(200, { id: 'vid1' }); await created.done() })
    expect(sentJson(0)).toEqual({ name: 'les.mp4', size: 3, mimeType: 'video/mp4', newFolderName: 'Nieuwe serie' })

    vi.mocked(fetch).mockClear()
    FakeXhr.instances = []
    const root = startUpload('  ')
    await act(async () => { (await nextXhrAsync()).respond(200, { id: 'vid2' }); await root.done() })
    expect(sentJson(0)).toEqual({ name: 'les.mp4', size: 3, mimeType: 'video/mp4' })
  })

  it('PUTs the file to the upload url and shows the progress', async () => {
    const { result, done } = startUpload('Series')
    const xhr = await nextXhrAsync()

    expect(xhr.open).toHaveBeenCalledWith('PUT', UPLOAD_URL)
    expect(xhr.send).toHaveBeenCalledWith(video)
    expect(result.current.uploading).toBe(true)

    act(() => xhr.progress(50, 100))
    expect(result.current.progress).toBe(50)

    await act(async () => { xhr.respond(200, { id: 'vid1' }); await done() })

    expect(result.current.uploading).toBe(false)
    expect(result.current.error).toBeNull()
    expect(result.current.progress).toBeNull()
  })

  it('sends the .srt with the id of the new video and then calls onDone', async () => {
    const { onDone, done } = startUpload('Series', true)
    const xhr = await nextXhrAsync()

    expect(onDone).not.toHaveBeenCalled()
    await act(async () => { xhr.respond(200, { id: 'vid1' }); await done() })

    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenLastCalledWith('/api/luisteren/subtitles', expect.objectContaining({ method: 'POST' }))
    const form = vi.mocked(fetch).mock.calls[1][1]!.body as FormData
    expect(form.get('videoId')).toBe('vid1')
    expect((form.get('file') as File).name).toBe('ondertitels.srt')
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('still reloads the tree when the video is in Drive but the .srt fails, so a retry does not upload the video twice', async () => {
    vi.mocked(fetch).mockImplementation((url: string | URL | Request) =>
      Promise.resolve(url === '/api/luisteren/upload' ? ok({ uploadUrl: UPLOAD_URL, folderId: 'f-s1' }) : fail('Geen geldig .srt-bestand.')))

    const { result, onDone, done } = startUpload('Series', true)
    await act(async () => { (await nextXhrAsync()).respond(200, { id: 'vid1' }); await done() })

    expect(onDone).toHaveBeenCalledOnce()
    expect(result.current.error).toBe('De video staat in Drive, maar de ondertitels niet: Geen geldig .srt-bestand.')
  })

  it('does not post subtitles when none were picked', async () => {
    const { onDone, done } = startUpload('Series')
    await act(async () => { (await nextXhrAsync()).respond(200, { id: 'vid1' }); await done() })

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('shows the error of the server and does not upload or call onDone', async () => {
    vi.mocked(fetch).mockResolvedValue(fail('Je opslag is vol (3 GB). Verwijder eerst iets.'))

    const { result, onDone, done } = startUpload('Series')
    await act(async () => { await done() })

    expect(result.current.error).toBe('Je opslag is vol (3 GB). Verwijder eerst iets.')
    expect(result.current.uploading).toBe(false)
    expect(FakeXhr.instances).toHaveLength(0)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('shows "Uploaden naar Drive is mislukt." when the PUT fails, without calling onDone', async () => {
    const rejected = startUpload('Series')
    await act(async () => { (await nextXhrAsync()).respond(500, { error: 'nope' }); await rejected.done() })
    expect(rejected.result.current.error).toBe('Uploaden naar Drive is mislukt.')
    expect(rejected.onDone).not.toHaveBeenCalled()

    FakeXhr.instances = []
    const broken = startUpload('Series')
    await act(async () => { (await nextXhrAsync()).breakDown(); await broken.done() })
    expect(broken.result.current.error).toBe('Uploaden naar Drive is mislukt.')
    expect(broken.result.current.uploading).toBe(false)
    expect(broken.onDone).not.toHaveBeenCalled()
  })

  it('deleteVideoAsync sends DELETE for the video and then calls onDone', async () => {
    vi.mocked(fetch).mockResolvedValue(ok({ ok: true }))
    const onDone = vi.fn()
    const { result } = renderHook(() => useListeningUpload(FOLDERS, onDone))

    await act(async () => { await result.current.deleteVideoAsync('vid1') })

    expect(fetch).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledWith('/api/luisteren/media/vid1', expect.objectContaining({ method: 'DELETE' }))
    expect(onDone).toHaveBeenCalledOnce()
    expect(result.current.error).toBeNull()
  })

  it('deleteVideoAsync shows the error of the server and does not call onDone', async () => {
    vi.mocked(fetch).mockResolvedValue(fail('Bestand niet gevonden.'))
    const onDone = vi.fn()
    const { result } = renderHook(() => useListeningUpload(FOLDERS, onDone))

    await act(async () => { await result.current.deleteVideoAsync('vid1') })

    expect(result.current.error).toBe('Bestand niet gevonden.')
    expect(onDone).not.toHaveBeenCalled()
  })
})
