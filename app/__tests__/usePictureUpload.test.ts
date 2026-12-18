import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

const { shrinkMock } = vi.hoisted(() => ({ shrinkMock: vi.fn() }))
vi.mock('../lib/imageResize', () => ({ shrinkImageAsync: shrinkMock }))

import { usePictureUpload } from '../hooks/usePictureUpload'

const ok = (data: unknown) => ({ ok: true, json: () => Promise.resolve(data) } as Response)
const fail = (error: string) => ({ ok: false, json: () => Promise.resolve({ error }) } as Response)
const small = new Blob(['jpg'], { type: 'image/jpeg' })
const photo = new File(['big photo'], 'IMG_1234.HEIC', { type: 'image/jpeg' })

function sentFields(call: number) {
  const form = vi.mocked(fetch).mock.calls[call][1]!.body as FormData
  return Object.fromEntries([...form.entries()].map(([key, value]) => [key, typeof value === 'string' ? value : 'blob']))
}

describe('usePictureUpload', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
    shrinkMock.mockResolvedValue(small)
  })

  it('shrinks the picked photo and names it after the file, without calling the AI', async () => {
    global.fetch = vi.fn()
    const { result } = renderHook(() => usePictureUpload(vi.fn()))

    await act(() => result.current.pickFileAsync(photo))

    expect(shrinkMock).toHaveBeenCalledWith(photo)
    expect(result.current.previewUrl).toBe('blob:preview')
    expect(result.current.name).toBe('img_1234')
    expect(result.current.text).toBe('')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('fills in the AI draft only when asked', async () => {
    global.fetch = vi.fn().mockResolvedValue(ok({ name: 'kom', text: 'de kom – the bowl' }))
    const { result } = renderHook(() => usePictureUpload(vi.fn()))
    await act(() => result.current.pickFileAsync(photo))

    await act(() => result.current.describeAsync())

    expect(fetch).toHaveBeenCalledWith('/api/vocabulary/describe', expect.objectContaining({ method: 'POST' }))
    expect(result.current.name).toBe('kom')
    expect(result.current.text).toBe('de kom – the bowl')
    expect(result.current.describing).toBe(false)
  })

  it('saves name, topic and text with the picture, clears the form but keeps the topic', async () => {
    global.fetch = vi.fn().mockResolvedValue(ok({ ok: true }))
    const onSaved = vi.fn()
    const { result } = renderHook(() => usePictureUpload(onSaved))
    await act(() => result.current.pickFileAsync(photo))
    act(() => result.current.setName('kom'))
    act(() => result.current.setText('de kom – the bowl'))
    expect(result.current.canSave).toBe(false)

    act(() => result.current.setTopic('Keuken'))
    let saved = false
    await act(async () => { saved = await result.current.saveAsync() })

    expect(saved).toBe(true)
    expect(fetch).toHaveBeenCalledOnce()
    expect(sentFields(0)).toEqual({ file: 'blob', name: 'kom', topic: 'Keuken', text: 'de kom – the bowl' })
    expect(onSaved).toHaveBeenCalled()
    expect(result.current.hasPicture).toBe(false)
    expect(result.current.topic).toBe('Keuken')
  })

  it('shows the error and keeps everything when saving fails', async () => {
    global.fetch = vi.fn().mockResolvedValue(fail('Er staat al een bestand met de naam kom in Keuken.'))
    const onSaved = vi.fn()
    const { result } = renderHook(() => usePictureUpload(onSaved))
    await act(() => result.current.pickFileAsync(photo))
    act(() => result.current.setText('x'))
    act(() => result.current.setTopic('Keuken'))

    await act(() => result.current.saveAsync())

    expect(result.current.error).toBe('Er staat al een bestand met de naam kom in Keuken.')
    expect(result.current.hasPicture).toBe(true)
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('keeps the picture so you can type the meaning yourself when the AI fails', async () => {
    global.fetch = vi.fn().mockResolvedValue(fail('AI request niet gelukt.'))
    const { result } = renderHook(() => usePictureUpload(vi.fn()))
    await act(() => result.current.pickFileAsync(photo))

    await act(() => result.current.describeAsync())

    expect(result.current.error).toBe('AI request niet gelukt.')
    expect(result.current.hasPicture).toBe(true)
  })

  it('shows why a picture cannot be read', async () => {
    shrinkMock.mockRejectedValue(new Error('Kon deze afbeelding niet lezen. Gebruik een jpg of png.'))
    global.fetch = vi.fn()
    const { result } = renderHook(() => usePictureUpload(vi.fn()))

    await act(() => result.current.pickFileAsync(photo))

    expect(result.current.error).toContain('Kon deze afbeelding niet lezen')
    expect(result.current.hasPicture).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('ignores the draft for a picture that was replaced in the meantime', async () => {
    let answer: (r: Response) => void = () => {}
    global.fetch = vi.fn().mockReturnValue(new Promise<Response>(resolve => { answer = resolve }))
    const { result } = renderHook(() => usePictureUpload(vi.fn()))
    await act(() => result.current.pickFileAsync(photo))

    let draft: Promise<void> = Promise.resolve()
    await act(async () => { draft = result.current.describeAsync() })
    await act(() => result.current.pickFileAsync(new File(['x'], 'tram.jpg', { type: 'image/jpeg' })))
    await act(async () => {
      answer(ok({ name: 'kom', text: 'de kom – the bowl' }))
      await draft
    })

    expect(result.current.name).toBe('tram')
    expect(result.current.text).toBe('')
    expect(result.current.describing).toBe(false)
  })
})
