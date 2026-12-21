import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ListeningUploadForm } from '../components/ListeningUploadForm'
import type { ListeningUpload } from '../hooks/useListeningUpload'

const makeUpload = (overrides: Partial<ListeningUpload> = {}): ListeningUpload => ({
  progress: null,
  uploading: false,
  error: null,
  uploadAsync: vi.fn().mockResolvedValue(undefined),
  uploadSubtitlesAsync: vi.fn(),
  deleteVideoAsync: vi.fn(),
  ...overrides,
})

const video = new File(['abc'], 'les.mp4', { type: 'video/mp4' })
const subtitle = new File(['srt'], 'les.srt')

describe('ListeningUploadForm', () => {
  it('suggests the folders of the tree', () => {
    const { container } = render(<ListeningUploadForm upload={makeUpload()} folderPaths={['Series', 'Series/Seizoen 1']} />)

    expect(Array.from(container.querySelectorAll('option')).map(o => o.getAttribute('value'))).toEqual(['Series', 'Series/Seizoen 1'])
  })

  it('cannot upload before a video is picked', () => {
    render(<ListeningUploadForm upload={makeUpload()} folderPaths={[]} />)

    expect(screen.getByRole('button', { name: 'Uploaden naar Drive' })).toBeDisabled()
  })

  it('calls uploadAsync with the video, the subtitles and the folder that were picked', () => {
    const upload = makeUpload()
    render(<ListeningUploadForm upload={upload} folderPaths={['Series']} />)

    fireEvent.change(screen.getByLabelText(/Video of audio/), { target: { files: [video] } })
    fireEvent.change(screen.getByLabelText(/Ondertitels/), { target: { files: [subtitle] } })
    fireEvent.change(screen.getByLabelText('Map'), { target: { value: 'Series' } })
    fireEvent.click(screen.getByRole('button', { name: 'Uploaden naar Drive' }))

    expect(upload.uploadAsync).toHaveBeenCalledWith({ file: video, subtitle, folderPath: 'Series' })
  })

  it('shows the progress and the error', () => {
    render(<ListeningUploadForm upload={makeUpload({ uploading: true, progress: 40, error: 'Je opslag is vol (3 GB). Verwijder eerst iets.' })} folderPaths={[]} />)

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
    expect(screen.getByRole('alert')).toHaveTextContent('Je opslag is vol')
  })
})
